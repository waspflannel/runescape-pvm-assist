import TargetMobReader from "alt1/targetmob";
import type { ImgRef, PointLike } from "alt1/base";
import type { Detector } from "../capture";
import type { DetectionEvent } from "../events";

const NULL_READS_BEFORE_LOST = 5;

export class TargetDetector implements Detector {
	readonly id = "target";
	private readonly reader = new TargetMobReader();
	private previous: { name: string; hp: number } | null = null;
	private nullReads = 0;
	private lostEmitted = false;

	get lastpos(): PointLike | null {
		return this.reader.lastpos;
	}

	onFrame(img: ImgRef): DetectionEvent[] {
		const reading = this.reader.read(img);
		if (!reading) {
			this.nullReads += 1;
			if (this.nullReads >= NULL_READS_BEFORE_LOST && !this.lostEmitted) {
				this.previous = null;
				this.lostEmitted = true;
				return [{ type: "targetlost" }];
			}
			return [];
		}

		this.nullReads = 0;
		this.lostEmitted = false;
		const changed = !this.previous || this.previous.name !== reading.name || this.previous.hp !== reading.hp;
		this.previous = { name: reading.name, hp: reading.hp };
		return changed ? [{ type: "target", name: reading.name, hp: reading.hp }] : [];
	}
}

export const targetNullReadThreshold = NULL_READS_BEFORE_LOST;
