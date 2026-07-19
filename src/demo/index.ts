import { emit, type DetectionEvent } from "../core/events";
import { setEnvironmentOverride, type EnvironmentSnapshot } from "../core/env";
import { araxxorEncounter } from "../encounters/araxxor";

export interface DemoScriptEntry {
	atMs: number;
	event: DetectionEvent;
}

export type DemoScript = DemoScriptEntry[];
export type DemoEnvironmentMode = "live" | "no-pixel" | "no-overlay" | "not-linked" | "healthy";

const simulatedBase: EnvironmentSnapshot = {
	hasAlt1: true,
	alt1Version: "1.5.4 (simulated)",
	permissionPixel: true,
	permissionOverlay: true,
	rsLinked: true,
	rsScaling: 1
};

const environmentModes: Record<Exclude<DemoEnvironmentMode, "live">, Partial<EnvironmentSnapshot>> = {
	"no-pixel": { ...simulatedBase, permissionPixel: false },
	"no-overlay": { ...simulatedBase, permissionOverlay: false },
	"not-linked": { ...simulatedBase, rsLinked: false, rsScaling: null },
	healthy: simulatedBase
};

function healthEvents(untilMs: number): DemoScriptEntry[] {
	const entries: DemoScriptEntry[] = [];
	for (let atMs = 0; atMs <= untilMs; atMs += 500) {
		entries.push({
			atMs,
			event: {
				type: "capturehealth",
				fps: Number((4.7 + Math.sin(atMs / 1200) * 0.35).toFixed(1)),
				lastFrameMs: 13 + (atMs / 500) % 4 * 2
			}
		});
	}
	return entries;
}

export function createHealthDemoScript(): DemoScript {
	return healthEvents(7500);
}

export function createFullKillScript(): DemoScript {
	const firstBoss = araxxorEncounter.bosses[0].name;
	const finalBoss = araxxorEncounter.bosses[1].name;
	const events: DemoScriptEntry[] = [
		{ atMs: 0, event: { type: "target", name: firstBoss, hp: 100000 } },
		{ atMs: 250, event: { type: "bosstimer", running: true, seconds: 0 } },
		{ atMs: 1200, event: { type: "target", name: firstBoss, hp: 75000 } },
		{ atMs: 2300, event: { type: "enrage", phase: 1, enrage: 0 } },
		{ atMs: 3200, event: { type: "target", name: firstBoss, hp: 500 } },
		{ atMs: 3800, event: { type: "target", name: firstBoss, hp: 5000 } },
		{ atMs: 4300, event: { type: "enrage", phase: 2, enrage: 20 } },
		{ atMs: 5400, event: { type: "target", name: firstBoss, hp: 700 } },
		{ atMs: 6000, event: { type: "target", name: firstBoss, hp: 5000 } },
		{ atMs: 6600, event: { type: "enrage", phase: 3, enrage: 25 } },
		{ atMs: 7600, event: { type: "target", name: finalBoss, hp: 100000 } },
		{ atMs: 8600, event: { type: "target", name: finalBoss, hp: 50000 } },
		{ atMs: 9600, event: { type: "target", name: finalBoss, hp: 25000 } },
		{ atMs: 10600, event: { type: "target", name: finalBoss, hp: 0 } }
	];
	for (let seconds = 1; seconds <= 10; seconds += 1) {
		events.push({ atMs: seconds * 1000, event: { type: "bosstimer", running: true, seconds } });
	}
	return [...events, ...healthEvents(11000)].sort((left, right) => left.atMs - right.atMs);
}

export function createAbandonedKillScript(): DemoScript {
	const firstBoss = araxxorEncounter.bosses[0].name;
	return [
		{ atMs: 0, event: { type: "target", name: firstBoss, hp: 100000 } },
		{ atMs: 500, event: { type: "bosstimer", running: true, seconds: 0 } },
		{ atMs: 1000, event: { type: "targetlost" } },
		{ atMs: 4500, event: { type: "capturehealth", fps: 4.9, lastFrameMs: 17 } }
	];
}

export interface DemoDriverOptions {
	setTime?: (atMs: number) => void;
}

export class DemoDriver {
	private timers: ReturnType<typeof setTimeout>[] = [];

	constructor(private readonly options: DemoDriverOptions = {}) {}

	setEnvironmentMode(mode: DemoEnvironmentMode): void {
		setEnvironmentOverride(mode === "live" ? null : environmentModes[mode]);
	}

	start(script: DemoScript = createFullKillScript()): void {
		this.stop();
		this.options.setTime?.(0);
		for (const entry of script) {
			this.timers.push(setTimeout(() => {
				this.options.setTime?.(entry.atMs);
				emit(entry.event);
			}, entry.atMs));
		}
	}

	startHealth(): void {
		this.start(createHealthDemoScript());
	}

	startFullKill(): void {
		this.start(createFullKillScript());
	}

	startAbandoned(): void {
		this.start(createAbandonedKillScript());
	}

	stop(): void {
		for (const timer of this.timers) {
			clearTimeout(timer);
		}
		this.timers = [];
	}
}

export function createDemoDriver(options: DemoDriverOptions = {}): DemoDriver {
	return new DemoDriver(options);
}
