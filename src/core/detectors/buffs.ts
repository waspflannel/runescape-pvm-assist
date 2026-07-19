import BuffReader, { Buff } from "alt1/buffs";
import type { ImgRef } from "alt1/base";
import type { Detector } from "../capture";
import type { DetectionEvent } from "../events";

const FIND_INTERVAL_MS = 2000;
const STABLE_FRAMES = 3;
const MIN_TESTED_PIXELS = 50;
const MIN_PASS_RATIO = 0.82;

export interface DebuffIconCapture {
	index: number;
	image: ImageData;
}

interface DebuffState {
	active: boolean;
	positiveFrames: number;
	negativeFrames: number;
}

function crop(buff: Buff): ImageData {
	const output = new ImageData(BuffReader.buffsize, BuffReader.buffsize);
	for (let y = 0; y < output.height; y += 1) {
		for (let x = 0; x < output.width; x += 1) {
			const source = ((buff.buffery + y) * buff.buffer.width + buff.bufferx + x) * 4;
			const target = (y * output.width + x) * 4;
			output.data[target] = buff.buffer.data[source] ?? 0;
			output.data[target + 1] = buff.buffer.data[source + 1] ?? 0;
			output.data[target + 2] = buff.buffer.data[source + 2] ?? 0;
			output.data[target + 3] = buff.buffer.data[source + 3] ?? 255;
		}
	}
	return output;
}

function passRatio(stats: { tested: number; failed: number; passed: number }): number {
	const compared = stats.tested;
	if (compared < MIN_TESTED_PIXELS) {
		return 0;
	}
	return compared === 0 ? 0 : stats.passed / compared;
}

export class DebuffDetector implements Detector {
	readonly id = "debuffs";
	private readonly reader = new BuffReader();
	private readonly icons = new Map<string, ImageData>();
	private readonly states = new Map<string, DebuffState>();
	private nextFindAt = 0;
	private lastSlots: DebuffIconCapture[] = [];
	private status = "bar-not-found";

	constructor(iconConfig: Record<string, ImageData> = {}) {
		this.reader.debuffs = true;
		for (const [id, icon] of Object.entries(iconConfig)) {
			this.icons.set(id, icon);
		}
	}

	get currentStatus(): string {
		return this.status;
	}

	getCapturedSlots(): DebuffIconCapture[] {
		return this.lastSlots.map((slot) => ({ index: slot.index, image: slot.image }));
	}

	setIcon(id: string, image: ImageData): void {
		this.icons.set(id, image);
	}

	onFrame(img: ImgRef): DetectionEvent[] {
		const now = Date.now();
		const events: DetectionEvent[] = [];
		if (!this.reader.pos) {
			if (now < this.nextFindAt) {
				return events;
			}
			this.nextFindAt = now + FIND_INTERVAL_MS;
			const found = this.reader.find(img);
			this.setStatus(found ? (this.icons.size > 0 ? "bar-found" : "bar-found-no-icons") : "bar-not-found", events);
			if (!found) {
				return events;
			}
		}

		const buffs = this.reader.read(img.toData());
		if (!buffs) {
			this.reader.pos = null;
			this.setStatus("bar-not-found", events);
			return events;
		}
		this.lastSlots = buffs.map((buff, index) => ({ index, image: crop(buff) }));
		if (this.icons.size === 0) {
			this.setStatus("bar-found-no-icons", events);
			return events;
		}
		this.setStatus("matching", events);
		for (const [id, icon] of this.icons) {
			const best = buffs.reduce((score, buff) => Math.max(score, passRatio(buff.countMatch(icon))), 0);
			const match = best >= MIN_PASS_RATIO;
			this.advance(id, match, best, events);
		}
		return events;
	}

	private advance(id: string, match: boolean, confidence: number, events: DetectionEvent[]): void {
		const state = this.states.get(id) ?? { active: false, positiveFrames: 0, negativeFrames: 0 };
		if (match) {
			state.positiveFrames += 1;
			state.negativeFrames = 0;
		} else {
			state.negativeFrames += 1;
			state.positiveFrames = 0;
		}
		if (!state.active && state.positiveFrames >= STABLE_FRAMES) {
			state.active = true;
			events.push({ type: "debuff", id, active: true, confidence });
		} else if (state.active && state.negativeFrames >= STABLE_FRAMES) {
			state.active = false;
			events.push({ type: "debuff", id, active: false, confidence: 1 - confidence });
		}
		this.states.set(id, state);
	}

	private setStatus(status: string, events: DetectionEvent[]): void {
		if (this.status === status) {
			return;
		}
		this.status = status;
		events.push({ type: "detectorstatus", detector: this.id, status, detail: "SDK BuffReader with debuffs enabled" });
	}
}

export const debuffMatchThreshold = { minTestedPixels: MIN_TESTED_PIXELS, minPassRatio: MIN_PASS_RATIO, stableFrames: STABLE_FRAMES };
