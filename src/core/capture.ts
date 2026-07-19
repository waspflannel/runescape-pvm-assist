import * as a1lib from "alt1/base";
import { emit, type DetectionEvent } from "./events";
import { getEnvironmentSnapshot, type EnvironmentSnapshot } from "./env";
import { settings, type Settings } from "./settings";

export interface Detector {
	id: string;
	onFrame(img: a1lib.ImgRef): DetectionEvent[];
	init?: () => void;
}

export interface DetectorStatus {
	id: string;
	errorCount: number;
	consecutiveErrors: number;
	suspended: boolean;
	lastError?: string;
}

export type DetectorStatusListener = (statuses: DetectorStatus[]) => void;

export interface CaptureLoopOptions {
	getEnvironment?: () => EnvironmentSnapshot;
	getSettings?: () => Settings;
	errorThreshold?: number;
}

interface DetectorEntry {
	detector: Detector;
	status: DetectorStatus;
}

const DEFAULT_ERROR_THRESHOLD = 3;

function now(): number {
	return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export class CaptureLoop {
	private readonly entries: DetectorEntry[] = [];
	private readonly statusListeners = new Set<DetectorStatusListener>();
	private readonly getEnvironment: () => EnvironmentSnapshot;
	private readonly getSettings: () => Settings;
	private readonly errorThreshold: number;
	private running = false;
	private busy = false;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private readonly frameTimes: number[] = [];

	constructor(options: CaptureLoopOptions = {}) {
		this.getEnvironment = options.getEnvironment ?? getEnvironmentSnapshot;
		this.getSettings = options.getSettings ?? settings.get.bind(settings);
		this.errorThreshold = options.errorThreshold ?? DEFAULT_ERROR_THRESHOLD;
	}

	register(detector: Detector): () => void {
		const entry: DetectorEntry = {
			detector,
			status: { id: detector.id, errorCount: 0, consecutiveErrors: 0, suspended: false }
		};
		this.entries.push(entry);
		if (detector.init) {
			try {
				detector.init();
			} catch (error) {
				this.recordError(entry, error);
			}
		}
		this.notifyStatuses();
		return () => {
			const index = this.entries.indexOf(entry);
			if (index >= 0) {
				this.entries.splice(index, 1);
				this.notifyStatuses();
			}
		};
	}

	onStatus(listener: DetectorStatusListener): () => void {
		this.statusListeners.add(listener);
		listener(this.getStatuses());
		return () => this.statusListeners.delete(listener);
	}

	getStatuses(): DetectorStatus[] {
		return this.entries.map(({ status }) => ({ ...status }));
	}

	start(): void {
		if (this.running) {
			return;
		}
		this.running = true;
		this.schedule();
	}

	stop(): void {
		this.running = false;
		if (this.timer !== null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
	}

	private schedule(): void {
		if (!this.running) {
			return;
		}
		const interval = Math.max(50, this.getSettings().captureIntervalMs);
		this.timer = setTimeout(() => {
			this.timer = null;
			this.tick();
			this.schedule();
		}, interval);
	}

	private tick(): void {
		if (this.busy) {
			return;
		}
		const environment = this.getEnvironment();
		if (!a1lib.hasAlt1 || environment.permissionPixel !== true || environment.rsLinked !== true) {
			return;
		}

		this.busy = true;
		const started = now();
		try {
			const image = a1lib.captureHoldFullRs();
			for (const entry of this.entries) {
				if (entry.status.suspended) {
					continue;
				}
				try {
					const events = entry.detector.onFrame(image);
					for (const event of events) {
						emit(event);
					}
					entry.status.consecutiveErrors = 0;
				} catch (error) {
					this.recordError(entry, error);
				}
			}
			const timestamp = Date.now();
			this.frameTimes.push(timestamp);
			while (this.frameTimes.length > 0 && timestamp - this.frameTimes[0] > 1000) {
				this.frameTimes.shift();
			}
			emit({
				type: "capturehealth",
				fps: this.frameTimes.length,
				lastFrameMs: Math.round(now() - started)
			});
		} finally {
			this.busy = false;
		}
	}

	private recordError(entry: DetectorEntry, error: unknown): void {
		entry.status.errorCount += 1;
		entry.status.consecutiveErrors += 1;
		entry.status.lastError = errorMessage(error);
		if (entry.status.consecutiveErrors > this.errorThreshold) {
			entry.status.suspended = true;
		}
		this.notifyStatuses();
	}

	private notifyStatuses(): void {
		const statuses = this.getStatuses();
		for (const listener of [...this.statusListeners]) {
			listener(statuses);
		}
	}
}
