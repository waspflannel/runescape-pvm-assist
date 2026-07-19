import BossTimerReader from "alt1/bosstimer";
import type { ImgRef } from "alt1/base";
import type { Detector } from "../capture";
import type { DetectionEvent } from "../events";

export type BossTimerStatus = "not found" | "found";
type StatusListener = (status: BossTimerStatus) => void;

export class BossTimerDetector implements Detector {
	readonly id = "bosstimer";
	private readonly reader = new BossTimerReader();
	private readonly listeners = new Set<StatusListener>();
	private status: BossTimerStatus = "not found";
	private lastSeconds: number | null = null;

	onStatus(listener: StatusListener): () => void {
		this.listeners.add(listener);
		listener(this.status);
		return () => this.listeners.delete(listener);
	}

	get currentStatus(): BossTimerStatus {
		return this.status;
	}

	onFrame(img: ImgRef): DetectionEvent[] {
		if (!this.reader.pos) {
			const position = this.reader.find(img);
			if (!position) {
				this.setStatus("not found");
				return [];
			}
			this.setStatus("found");
		}

		const reading = this.reader.read(img);
		if (!reading || reading.time === this.lastSeconds) {
			return [];
		}
		this.lastSeconds = reading.time;
		return [{ type: "bosstimer", running: true, seconds: reading.time }];
	}

	private setStatus(status: BossTimerStatus): void {
		if (this.status === status) {
			return;
		}
		this.status = status;
		for (const listener of [...this.listeners]) {
			listener(status);
		}
	}
}
