import type { ImgRef } from "alt1/base";
import type { DetectionEvent } from "./events";
import type { Detector } from "./capture";
import { ExperimentalFramework } from "./experimental";

export class ExperimentalCaptureDetector implements Detector {
	readonly id = "experimental";

	constructor(private readonly framework: ExperimentalFramework) {}

	onFrame(image: ImgRef): DetectionEvent[] {
		return this.framework.runFrame(image.toData());
	}
}
