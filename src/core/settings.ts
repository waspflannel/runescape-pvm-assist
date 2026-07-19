import type { SpecialForm } from "../encounters/types";

export type ClosedPath = "minions" | "acid" | "darkness" | null;

export interface RegionSetting {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface Settings {
	schemaVersion: number;
	captureIntervalMs: number;
	masterVolume: number;
	alertsEnabled: boolean;
	expertMode: boolean;
	closedPath: ClosedPath;
	calibrationEnabled: boolean;
	alertToggles: Record<string, boolean>;
	experimentalToggles: Record<string, boolean>;
	form: SpecialForm | null;
	regions: {
		enrage: RegionSetting | null;
	};
}

export type SettingsListener = (settings: Settings) => void;

const SETTINGS_KEY = "assist.settings";
const CURRENT_SCHEMA_VERSION = 1;

export const defaultSettings: Settings = {
	schemaVersion: CURRENT_SCHEMA_VERSION,
	captureIntervalMs: 200,
	masterVolume: 0.7,
	alertsEnabled: true,
	expertMode: false,
	closedPath: null,
	calibrationEnabled: false,
	alertToggles: {},
	experimentalToggles: {},
	form: null,
	regions: { enrage: null }
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function numberOrDefault(value: unknown, fallback: number, min: number, max: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.min(max, Math.max(min, value));
}

function readRegion(value: unknown): RegionSetting | null {
	if (!isRecord(value)) {
		return null;
	}
	const x = value.x;
	const y = value.y;
	const w = value.w;
	const h = value.h;
	if (![x, y, w, h].every((part) => typeof part === "number" && Number.isFinite(part))) {
		return null;
	}
	if ((w as number) <= 0 || (h as number) <= 0) {
		return null;
	}
	return { x: x as number, y: y as number, w: w as number, h: h as number };
}

function readAlertToggles(value: unknown): Record<string, boolean> {
	if (!isRecord(value)) {
		return {};
	}
	return Object.fromEntries(Object.entries(value).filter(([, enabled]) => typeof enabled === "boolean")) as Record<string, boolean>;
}

function readForm(value: unknown): SpecialForm | null {
	return value === "melee" || value === "magic" || value === "ranged" ? value : null;
}

function normalize(value: unknown): Settings {
	const raw = isRecord(value) ? value : {};
	const closedPath = raw.closedPath === "minions" || raw.closedPath === "acid" || raw.closedPath === "darkness"
		? raw.closedPath
		: null;
	const rawRegions = isRecord(raw.regions) ? raw.regions : {};

	return {
		schemaVersion: CURRENT_SCHEMA_VERSION,
		captureIntervalMs: numberOrDefault(raw.captureIntervalMs, defaultSettings.captureIntervalMs, 50, 5000),
		masterVolume: numberOrDefault(raw.masterVolume, defaultSettings.masterVolume, 0, 1),
		alertsEnabled: typeof raw.alertsEnabled === "boolean" ? raw.alertsEnabled : defaultSettings.alertsEnabled,
		expertMode: typeof raw.expertMode === "boolean" ? raw.expertMode : defaultSettings.expertMode,
		closedPath,
		calibrationEnabled: typeof raw.calibrationEnabled === "boolean" ? raw.calibrationEnabled : defaultSettings.calibrationEnabled,
		alertToggles: readAlertToggles(raw.alertToggles),
		experimentalToggles: readAlertToggles(raw.experimentalToggles),
		form: readForm(raw.form),
		regions: {
			enrage: readRegion(rawRegions.enrage)
		}
	};
}

function migrate(raw: unknown): Settings {
	const candidate = isRecord(raw) ? raw : {};
	const version = typeof candidate.schemaVersion === "number" ? candidate.schemaVersion : 0;

	// Version 0 is the unversioned shape. Future migrations should add an explicit
	// branch here instead of silently changing stored values in place.
	switch (version) {
		case 0:
		case CURRENT_SCHEMA_VERSION:
		default:
			return normalize(candidate);
	}
}

function readStoredSettings(): Settings {
	try {
		if (typeof localStorage === "undefined") {
			return { ...defaultSettings };
		}
		const stored = localStorage.getItem(SETTINGS_KEY);
		return stored ? migrate(JSON.parse(stored)) : { ...defaultSettings };
	} catch {
		return { ...defaultSettings };
	}
}

export class SettingsStore {
	private current: Settings = readStoredSettings();
	private readonly listeners = new Set<SettingsListener>();

	get(): Settings {
		return { ...this.current };
	}

	subscribe(listener: SettingsListener): () => void {
		this.listeners.add(listener);
		listener(this.get());
		return () => this.listeners.delete(listener);
	}

	update(patch: Partial<Omit<Settings, "schemaVersion">>): Settings {
		this.current = normalize({ ...this.current, ...patch });
		this.persist();
		const next = this.get();
		for (const listener of [...this.listeners]) {
			listener(next);
		}
		return next;
	}

	set<K extends keyof Omit<Settings, "schemaVersion">>(key: K, value: Settings[K]): Settings {
		return this.update({ [key]: value } as Partial<Omit<Settings, "schemaVersion">>);
	}

	private persist(): void {
		try {
			if (typeof localStorage !== "undefined") {
				localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.current));
			}
		} catch {
			// Settings remain usable for this session if storage is unavailable.
		}
	}
}

export const settings = new SettingsStore();
