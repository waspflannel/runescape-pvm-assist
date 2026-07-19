import * as a1lib from "alt1/base";
import * as OCR from "alt1/ocr";
import { on as onEvent, type DetectionEvent } from "../events";
import { settings, type RegionSetting } from "../settings";
import type { Detector } from "../capture";
import { parseEnrageText, validateEnrageRead, type EnrageDropReason, type ParsedEnrage } from "./enrage-parser";

const enrageFont = require("alt1/fonts/aa_8px_mono.js") as OCR.FontDefinition;
const ENRAGE_COLORS: OCR.ColortTriplet[] = [[255, 255, 255], [255, 203, 5], [255, 255, 0]];

export type EnrageDetectorStatus = "uncalibrated" | "ready";
export interface EnrageDiagnostics {
	status: EnrageDetectorStatus;
	rawText: string;
	droppedReason: EnrageDropReason | null;
}
type StatusListener = (diagnostics: EnrageDiagnostics) => void;

function captureRegion(region: RegionSetting): ImageData {
	return a1lib.capture(region.x, region.y, region.w, region.h);
}

export class EnrageDetector implements Detector {
	readonly id = "enrage";
	private readonly listeners = new Set<StatusListener>();
	private previous: ParsedEnrage | null = null;
	private status: EnrageDetectorStatus = "uncalibrated";
	private rawText = "";
	private droppedReason: EnrageDropReason | null = null;
	private unsubscribeTargetLost: (() => void) | null = null;

	init(): void {
		this.unsubscribeTargetLost = onEvent("targetlost", () => this.reset());
	}

	onStatus(listener: StatusListener): () => void {
		this.listeners.add(listener);
		listener(this.getDiagnostics());
		return () => this.listeners.delete(listener);
	}

	getDiagnostics(): EnrageDiagnostics {
		return { status: this.status, rawText: this.rawText, droppedReason: this.droppedReason };
	}

	reset(): void {
		this.previous = null;
		this.rawText = "";
		this.droppedReason = null;
		this.setStatus("uncalibrated");
	}

	onFrame(_img: a1lib.ImgRef): DetectionEvent[] {
		const region = settings.get().regions.enrage;
		if (!region) {
			this.droppedReason = null;
			this.rawText = "";
			this.setStatus("uncalibrated");
			return [];
		}
		this.setStatus("ready");

		const image = captureRegion(region);
		const read = OCR.findReadLine(image, enrageFont, ENRAGE_COLORS, Math.floor(image.width / 2), Math.floor(image.height / 2), image.width, image.height);
		this.rawText = read.text;
		const parsed = parseEnrageText(read.text);
		if (!parsed) {
			this.droppedReason = null;
			return [];
		}

		const validation = validateEnrageRead(this.previous, parsed);
		if (!validation.accepted) {
			this.droppedReason = validation.reason;
			this.notifyStatus();
			return [];
		}
		this.droppedReason = null;
		if (this.previous?.phase === parsed.phase && this.previous.enrage === parsed.enrage) {
			return [];
		}
		this.previous = parsed;
		this.notifyStatus();
		return [{ type: "enrage", phase: parsed.phase, enrage: parsed.enrage }];
	}

	private setStatus(status: EnrageDetectorStatus): void {
		if (this.status === status) {
			return;
		}
		this.status = status;
		this.notifyStatus();
	}

	private notifyStatus(): void {
		const diagnostics = this.getDiagnostics();
		for (const listener of [...this.listeners]) {
			listener(diagnostics);
		}
	}
}
