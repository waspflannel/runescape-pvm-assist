import * as a1lib from "alt1/base";
import { onAny } from "./events";
import { getEnvironmentSnapshot } from "./env";
import { settings, type RegionSetting } from "./settings";
import type { CaptureLoop, DetectorStatus } from "./capture";
import type { TargetDetector } from "./detectors/target";
import type { BossTimerDetector } from "./detectors/bosstimer";
import type { EnrageDetector } from "./detectors/enrage";
import type { DebuffDetector } from "./detectors/buffs";

interface CalibrationCapture {
	createdAt: number;
	kind: string;
	region: RegionSetting | null;
	image: ImageData;
}

function getElement<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);
	if (!element) {
		throw new Error(`Missing calibration element: #${id}`);
	}
	return element as T;
}

function numberInput(id: string): number {
	return Number(getElement<HTMLInputElement>(id).value);
}

function formatStatus(statuses: DetectorStatus[]): object {
	return {
		kind: "detector-status",
		statuses: statuses.map((status) => ({ id: status.id, suspended: status.suspended, errors: status.errorCount }))
	};
}

export class CalibrationController {
	private readonly captures: CalibrationCapture[] = [];
	private readonly logLines: string[] = [];
	private readonly specialTimeline: Array<{ t: number; specialId: string; source: string }> = [];
	private current: CalibrationCapture | null = null;
	private activeFightStartedAt: number | null = null;
	private objectUrl: string | null = null;
	private readonly unsubscribers: Array<() => void> = [];

	constructor(
		private readonly targetDetector: TargetDetector,
		private readonly bossTimerDetector: BossTimerDetector,
		private readonly enrageDetector: EnrageDetector,
		private readonly captureLoop: CaptureLoop,
		private readonly debuffDetector?: DebuffDetector
	) {
		this.appendLog({ kind: "calibration", status: "ready", at: Date.now() });
	}

	bind(): void {
		getElement<HTMLButtonElement>("capture-full").addEventListener("click", () => this.captureFull());
		getElement<HTMLButtonElement>("capture-target").addEventListener("click", () => this.captureTarget());
		getElement<HTMLButtonElement>("capture-manual").addEventListener("click", () => this.captureManual());
		getElement<HTMLButtonElement>("capture-debuff-icons").addEventListener("click", () => this.captureDebuffIcons());
		getElement<HTMLButtonElement>("use-as-enrage").addEventListener("click", () => this.useCurrentAsEnrage());
		getElement<HTMLButtonElement>("copy-detector-log").addEventListener("click", () => void this.copyLog());
		getElement<HTMLButtonElement>("download-detector-log").addEventListener("click", () => this.downloadLog());
		getElement<HTMLButtonElement>("download-special-timeline").addEventListener("click", () => this.downloadTimeline());

		this.unsubscribers.push(onAny((event) => {
			this.appendLog({ kind: "event", at: Date.now(), event });
			if (event.type === "fightstate") {
				if (event.state.status === "active" && this.activeFightStartedAt !== event.state.startedAt) {
					this.specialTimeline.length = 0;
				}
				this.activeFightStartedAt = event.state.status === "active" ? event.state.startedAt : null;
			}
			if (event.type === "specialobserved" && settings.get().calibrationEnabled && this.activeFightStartedAt !== null) {
				this.specialTimeline.push({ t: Math.max(0, event.at - this.activeFightStartedAt), specialId: event.specialId, source: event.source });
			}
		}));
		this.unsubscribers.push(this.bossTimerDetector.onStatus((status) => this.appendLog({ kind: "bosstimer", at: Date.now(), status })));
		this.unsubscribers.push(this.enrageDetector.onStatus((diagnostics) => this.appendLog({ kind: "enrage-status", at: Date.now(), diagnostics })));
		this.unsubscribers.push(this.captureLoop.onStatus((statuses) => this.appendLog(formatStatus(statuses))));
	}

	destroy(): void {
		for (const unsubscribe of this.unsubscribers) {
			unsubscribe();
		}
		if (this.objectUrl) {
			URL.revokeObjectURL(this.objectUrl);
		}
	}

	private captureFull(): void {
		if (!this.canCapture()) {
			this.setMessage("Full-frame capture needs Alt1, pixel permission, and a linked client.");
			return;
		}
		const image = a1lib.captureHoldFullRs().toData();
		this.saveCapture("full-frame", image, null);
	}

	private captureTarget(): void {
		if (!this.canCapture()) {
			this.setMessage("Target capture needs Alt1, pixel permission, and a linked client.");
			return;
		}
		const position = this.targetDetector.lastpos;
		if (!position) {
			this.setMessage("Target panel has not been located yet.");
			return;
		}
		const region = this.safeRegion({ x: position.x - 190, y: position.y - 100, w: 380, h: 170 });
		if (!region) {
			this.setMessage("Target panel returned an invalid capture rectangle.");
			return;
		}
		this.saveCapture("target-panel", a1lib.capture(region.x, region.y, region.w, region.h), region);
	}

	private captureManual(): void {
		const region = this.safeRegion({ x: numberInput("manual-x"), y: numberInput("manual-y"), w: numberInput("manual-w"), h: numberInput("manual-h") });
		if (!region || !this.canCapture()) {
			this.setMessage("Manual capture needs a valid rectangle plus Alt1 pixel access.");
			return;
		}
		this.saveCapture("manual", a1lib.capture(region.x, region.y, region.w, region.h), region);
	}

	private saveCapture(kind: string, image: ImageData, region: RegionSetting | null): void {
		const capture: CalibrationCapture = { createdAt: Date.now(), kind, region, image };
		this.captures.push(capture);
		while (this.captures.length > 20) {
			this.captures.shift();
		}
		this.current = capture;
		this.renderPreview(capture);
		getElement<HTMLButtonElement>("use-as-enrage").disabled = region === null;
		getElement<HTMLSpanElement>("calibration-capture-count").textContent = `${this.captures.length} / 20 captures`;
		this.setMessage(`${kind} capture stored in memory.`);
		this.appendLog({ kind: "capture", at: capture.createdAt, captureType: kind, region });
	}

	private renderPreview(capture: CalibrationCapture): void {
		const canvas = getElement<HTMLCanvasElement>("calibration-preview");
		const scale = Math.min(1, 320 / capture.image.width, 150 / capture.image.height);
		canvas.width = Math.max(1, Math.floor(capture.image.width * scale));
		canvas.height = Math.max(1, Math.floor(capture.image.height * scale));
		const source = document.createElement("canvas");
		source.width = capture.image.width;
		source.height = capture.image.height;
		source.getContext("2d")?.putImageData(capture.image, 0, 0);
		const context = canvas.getContext("2d");
		context?.clearRect(0, 0, canvas.width, canvas.height);
		context?.drawImage(source, 0, 0, canvas.width, canvas.height);

		if (this.objectUrl) {
			URL.revokeObjectURL(this.objectUrl);
		}
		canvas.toBlob((blob) => {
			if (!blob) {
				return;
			}
			this.objectUrl = URL.createObjectURL(blob);
			const link = getElement<HTMLAnchorElement>("calibration-download");
			link.href = this.objectUrl;
			link.hidden = false;
		}, "image/png");
	}

	private useCurrentAsEnrage(): void {
		if (!this.current?.region) {
			return;
		}
		settings.set("regions", { enrage: this.current.region });
		this.setMessage("Latest capture is now the enrage OCR region.");
		this.appendLog({ kind: "region", at: Date.now(), region: this.current.region, name: "enrage" });
	}

	private captureDebuffIcons(): void {
		const slots = this.debuffDetector?.getCapturedSlots() ?? [];
		const output = getElement<HTMLElement>("debuff-icon-captures");
		output.replaceChildren();
		if (slots.length === 0) {
			this.setMessage("No debuff bar slots are available yet; link the client and wait for a read.");
			return;
		}
		for (const slot of slots) {
			const canvas = document.createElement("canvas");
			canvas.width = slot.image.width;
			canvas.height = slot.image.height;
			canvas.getContext("2d")?.putImageData(slot.image, 0, 0);
			canvas.className = "debuff-icon-preview";
			const link = document.createElement("a");
			link.className = "download-link debuff-icon-link";
			link.textContent = `Save slot ${slot.index + 1}`;
			link.download = `debuff-slot-${slot.index + 1}.data.png`;
			link.href = canvas.toDataURL("image/png");
			output.append(canvas, link);
		}
		this.setMessage(`${slots.length} current debuff slot${slots.length === 1 ? "" : "s"} ready to save.`);
		this.appendLog({ kind: "debuff-icon-capture", at: Date.now(), slots: slots.length });
	}

	private canCapture(): boolean {
		const environment = getEnvironmentSnapshot();
		return a1lib.hasAlt1 && environment.permissionPixel === true && environment.rsLinked === true;
	}

	private safeRegion(region: RegionSetting): RegionSetting | null {
		if (![region.x, region.y, region.w, region.h].every((value) => Number.isFinite(value)) || region.w <= 0 || region.h <= 0) {
			return null;
		}
		return { x: Math.round(region.x), y: Math.round(region.y), w: Math.max(1, Math.round(region.w)), h: Math.max(1, Math.round(region.h)) };
	}

	private setMessage(message: string): void {
		getElement<HTMLParagraphElement>("calibration-message").textContent = message;
	}

	private getLogText(): string {
		return this.logLines.join("\n");
	}

	private appendLog(entry: object): void {
		this.logLines.push(JSON.stringify(entry));
		while (this.logLines.length > 500) {
			this.logLines.shift();
		}
		const output = document.getElementById("detector-log");
		if (output) {
			output.textContent = this.getLogText();
			output.scrollTop = output.scrollHeight;
		}
	}

	private async copyLog(): Promise<void> {
		try {
			await navigator.clipboard.writeText(this.getLogText());
			this.setMessage("Detector log copied.");
		} catch {
			this.setMessage("Clipboard access is unavailable; use Download log.");
		}
	}

	private downloadLog(): void {
		const blob = new Blob([this.getLogText()], { type: "application/jsonl" });
		const link = document.createElement("a");
		link.href = URL.createObjectURL(blob);
		link.download = "detector-log.jsonl";
		link.click();
		URL.revokeObjectURL(link.href);
	}

	private downloadTimeline(): void {
		const blob = new Blob([JSON.stringify(this.specialTimeline, null, 2)], { type: "application/json" });
		const link = document.createElement("a");
		link.href = URL.createObjectURL(blob);
		link.download = "special-timeline.json";
		link.click();
		URL.revokeObjectURL(link.href);
		this.setMessage(`${this.specialTimeline.length} special timeline entries exported.`);
	}
}
