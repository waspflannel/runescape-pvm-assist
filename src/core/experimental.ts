import type { DetectionEvent, ExperimentalBudgetEvent, ExperimentalEvent } from "./events";

export interface ExperimentalFixtureFrame {
	kind: "experimental-fixture";
	webShieldQuality?: number;
	webShieldPresent?: boolean;
	acidSpiderQuality?: number;
	acidSpiderPresent?: boolean;
	acidPercent?: number;
	prayerKind?: "mage" | "range" | "unknown";
	prayerQuality?: number;
	costMs?: number;
}

export type ExperimentalFrame = ImageData | ExperimentalFixtureFrame;
export type ExperimentalState = "detected" | "cleared";

export interface ExperimentalResult {
	state: ExperimentalState;
	quality: number;
	detail: string;
	specialId?: string;
	costMs?: number;
}

export interface ExperimentalFeature {
	id: string;
	label: string;
	everyNFrames: number;
	qualityThreshold: number;
	windowSize: number;
	detector: (frame: ExperimentalFrame) => ExperimentalResult;
}

export interface ExperimentalFeatureStatus {
	id: string;
	label: string;
	enabled: boolean;
	suspended: boolean;
	everyNFrames: number;
	qualityWindow: number[];
	lastQuality: number | null;
}

export interface ExperimentalFrameworkOptions {
	budgetMs?: number;
	isEnabled?: (featureId: string) => boolean;
}

function now(): number {
	return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function isFixture(frame: ExperimentalFrame): frame is ExperimentalFixtureFrame {
	return typeof frame === "object" && frame !== null && "kind" in frame && frame.kind === "experimental-fixture";
}

export class ExperimentalFramework {
	private readonly features = new Map<string, ExperimentalFeature>();
	private readonly statuses = new Map<string, ExperimentalFeatureStatus>();
	private frameNumber = 0;
	private decimationBoost = 0;
	private inFight = false;
	private readonly budgetMs: number;
	private readonly isEnabled: (featureId: string) => boolean;

	constructor(options: ExperimentalFrameworkOptions = {}) {
		this.budgetMs = options.budgetMs ?? 2;
		this.isEnabled = options.isEnabled ?? (() => false);
	}

	register(feature: ExperimentalFeature): void {
		this.features.set(feature.id, feature);
		this.statuses.set(feature.id, {
			id: feature.id,
			label: feature.label,
			enabled: false,
			suspended: false,
			everyNFrames: Math.max(1, feature.everyNFrames),
			qualityWindow: [],
			lastQuality: null
		});
	}

	startFight(): void {
		this.inFight = true;
		this.frameNumber = 0;
		this.decimationBoost = 0;
		for (const [id, feature] of this.features) {
			this.statuses.set(id, {
				id,
				label: feature.label,
				enabled: this.isEnabled(id),
				suspended: false,
				everyNFrames: Math.max(1, feature.everyNFrames),
				qualityWindow: [],
				lastQuality: null
			});
		}
	}

	endFight(): void {
		this.inFight = false;
	}

	getStatuses(): ExperimentalFeatureStatus[] {
		return [...this.statuses.values()].map((status) => ({ ...status, qualityWindow: [...status.qualityWindow] }));
	}

	runFrame(frame: ExperimentalFrame, at = Date.now()): DetectionEvent[] {
		this.frameNumber += 1;
		if (!this.inFight) {
			return [];
		}
		const events: DetectionEvent[] = [];
		const costs: ExperimentalBudgetEvent["features"] = [];
		let totalMs = 0;
		for (const [id, feature] of this.features) {
			const status = this.statuses.get(id);
			if (!status) {
				continue;
			}
			status.enabled = this.isEnabled(id);
			if (!status.enabled || status.suspended) {
				continue;
			}
			const cadence = Math.max(1, status.everyNFrames + this.decimationBoost);
			if (this.frameNumber % cadence !== 0) {
				continue;
			}
			const started = now();
			const result = feature.detector(frame);
			const measuredCost = result.costMs ?? (now() - started);
			totalMs += measuredCost;
			costs.push({ id, costMs: Number(measuredCost.toFixed(2)), everyNFrames: cadence, suspended: status.suspended });
			this.recordResult(feature, status, result, at, events);
		}
		if (isFixture(frame) && frame.costMs !== undefined) {
			totalMs += frame.costMs;
		}
		if (totalMs > this.budgetMs) {
			this.decimationBoost = Math.min(12, this.decimationBoost + 1);
		}
		events.push({ type: "experimentalbudget", totalMs: Number(totalMs.toFixed(2)), budgetMs: this.budgetMs, features: costs });
		return events;
	}

	private recordResult(feature: ExperimentalFeature, status: ExperimentalFeatureStatus, result: ExperimentalResult, at: number, events: DetectionEvent[]): void {
		const quality = Math.max(0, Math.min(1, result.quality));
		status.lastQuality = quality;
		status.qualityWindow.push(quality);
		while (status.qualityWindow.length > feature.windowSize) {
			status.qualityWindow.shift();
		}
		if (status.qualityWindow.length >= feature.windowSize) {
			const average = status.qualityWindow.reduce((sum, value) => sum + value, 0) / status.qualityWindow.length;
			if (average < feature.qualityThreshold) {
				status.suspended = true;
				events.push(this.event(feature, "disabled", quality, at, `Self-disabled — rolling confidence ${average.toFixed(2)} below ${feature.qualityThreshold.toFixed(2)}.`));
				return;
			}
		}
		events.push(this.event(feature, result.state, quality, at, result.detail, result.specialId));
	}

	private event(feature: ExperimentalFeature, state: ExperimentalEvent["state"], quality: number, at: number, detail: string, specialId?: string): ExperimentalEvent {
		return { type: "experimental", experimental: true, featureId: feature.id, label: feature.label, state, quality, detail, specialId, at };
	}
}

export function isExperimentalFixture(frame: ExperimentalFrame): frame is ExperimentalFixtureFrame {
	return isFixture(frame);
}
