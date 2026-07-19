import { emit, type DetectionEvent } from "../core/events";
import {
	setEnvironmentOverride,
	type EnvironmentSnapshot
} from "../core/env";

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

export function createDemoScript(): DemoScript {
	return Array.from({ length: 16 }, (_, index) => ({
		atMs: index * 500,
		event: {
			type: "capturehealth" as const,
			fps: Number((4.7 + Math.sin(index / 2) * 0.35).toFixed(1)),
			lastFrameMs: 13 + (index % 4) * 2
		}
	}));
}

export class DemoDriver {
	private timers: ReturnType<typeof setTimeout>[] = [];

	setEnvironmentMode(mode: DemoEnvironmentMode): void {
		setEnvironmentOverride(mode === "live" ? null : environmentModes[mode]);
	}

	start(): void {
		this.stop();
		for (const entry of createDemoScript()) {
			this.timers.push(setTimeout(() => emit(entry.event), entry.atMs));
		}
	}

	stop(): void {
		for (const timer of this.timers) {
			clearTimeout(timer);
		}
		this.timers = [];
	}
}

export function createDemoDriver(): DemoDriver {
	return new DemoDriver();
}
