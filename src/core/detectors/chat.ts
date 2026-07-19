import ChatBoxReader, { defaultcolors, type ChatLine } from "alt1/chatbox";
import * as a1lib from "alt1/base";
import type { ImgRef } from "alt1/base";
import type { Detector } from "../capture";
import type { DetectionEvent } from "../events";
import type { EncounterDefinition } from "../../encounters/types";

const FIND_INTERVAL_MS = 2000;
const READ_FAILURES_BEFORE_REFIND = 3;

export type ChatDetectorStatus = "searching" | "found";

function normalize(text: string): string {
	return text
		.replace(/^\s*(?:\[[^\]]+\]\s*)+/, "")
		.replace(/^\s*\d{1,2}:\d{2}\s*/, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}

export function normalizeChatLine(text: string): string {
	return normalize(text);
}

export class ChatDetector implements Detector {
	readonly id = "chat";
	private readonly reader = new ChatBoxReader();
	private readonly encounter: EncounterDefinition;
	private nextFindAt = 0;
	private readFailures = 0;
	private status: ChatDetectorStatus = "searching";

	constructor(encounter: EncounterDefinition) {
		this.encounter = encounter;
		// Keep the SDK's standard colors and make the chosen set explicit in logs.
		this.reader.readargs.colors = defaultcolors.map(([r, g, b]) => a1lib.mixColor(r, g, b));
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
			this.setStatus(found ? "found" : "searching", events);
			if (!found) {
				return events;
			}
		}

		const lines = this.reader.read(img);
		if (lines === null) {
			this.readFailures += 1;
			if (this.readFailures >= READ_FAILURES_BEFORE_REFIND) {
				this.reader.pos = null;
				this.readFailures = 0;
				this.setStatus("searching", events);
			}
			return events;
		}
		this.readFailures = 0;
		for (const line of lines) {
			this.appendLineEvents(line, events);
		}
		return events;
	}

	private appendLineEvents(line: ChatLine, events: DetectionEvent[]): void {
		const raw = line.text.trim();
		const text = normalize(raw);
		if (!text) {
			return;
		}
		const pattern = this.encounter.chatPatterns.find((candidate) => text.includes(candidate.match.toLowerCase()));
		events.push({ type: "chatline", raw, matched: Boolean(pattern) });
		if (pattern) {
			events.push({ type: "chatmatch", patternId: pattern.id, raw, specialId: pattern.specialId });
		}
	}

	private setStatus(status: ChatDetectorStatus, events: DetectionEvent[]): void {
		if (this.status === status) {
			return;
		}
		this.status = status;
		events.push({ type: "detectorstatus", detector: this.id, status, detail: "SDK ChatBoxReader" });
	}
}
