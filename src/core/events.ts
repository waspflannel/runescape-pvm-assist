import type { PhaseNumber, SpecialForm } from "../encounters/types";
import type { FightState } from "./state/types";
import type { ExperimentalFixtureFrame } from "./experimental";

export interface CaptureHealthEvent {
	type: "capturehealth";
	fps: number;
	lastFrameMs: number;
}

export interface TargetEvent {
	type: "target";
	name: string;
	hp: number;
}

export interface TargetLostEvent {
	type: "targetlost";
}

export interface BossTimerEvent {
	type: "bosstimer";
	running: boolean;
	seconds: number;
}

export interface EnrageEvent {
	type: "enrage";
	phase: PhaseNumber;
	enrage: number;
}

export interface ChatLineEvent {
	type: "chatline";
	raw: string;
	matched: boolean;
}

export interface ChatMatchEvent {
	type: "chatmatch";
	patternId: string;
	raw: string;
	specialId?: string;
}

export interface DebuffEvent {
	type: "debuff";
	id: string;
	active: boolean;
	confidence: number;
}

export interface SpecialObservedEvent {
	type: "specialobserved";
	specialId: string;
	source: "detected" | "resynced" | "tagged";
	at: number;
}

export interface ResyncEvent {
	type: "resync";
	at: number;
}

export interface FormSelectEvent {
	type: "formselect";
	form: SpecialForm | null;
	at: number;
}

export type ForecastConfidence = "certain" | "likely" | "guess";

export interface ForecastCandidate {
	specialId: string;
	label: string;
	autosUntil: number;
	secondsUntil: number;
	responseText: string;
}

export interface ForecastEvent {
	type: "forecast";
	active: boolean;
	form: SpecialForm | null;
	candidates: ForecastCandidate[];
	confidence: ForecastConfidence;
	autosSince: number;
	lastSpecial: { specialId: string; at: number; source: SpecialObservedEvent["source"] } | null;
	awaitingTag: boolean;
	at: number;
}

export interface ExperimentalEvent {
	type: "experimental";
	experimental: true;
	featureId: string;
	label: string;
	state: "detected" | "cleared" | "disabled";
	quality: number;
	detail: string;
	specialId?: string;
	at: number;
}

export interface ExperimentalBudgetEvent {
	type: "experimentalbudget";
	totalMs: number;
	budgetMs: number;
	features: Array<{ id: string; costMs: number; everyNFrames: number; suspended: boolean }>;
}

export interface ExperimentalFixtureEvent {
	type: "experimentalfixture";
	frame: ExperimentalFixtureFrame;
	at: number;
}

export interface DetectorStatusEvent {
	type: "detectorstatus";
	detector: string;
	status: string;
	detail?: string;
}

export interface AlertEvent {
	type: "alert";
	alertId: string;
	tier: "info" | "act";
	windowText: string;
	overlayText: string;
	audioClip: string;
	occurredAt: number;
	experimental?: boolean;
}

export interface DemoAssertionEvent {
	type: "demoassertion";
	name: string;
	passed: boolean;
	detail: string;
}

export interface FightStateEvent {
	type: "fightstate";
	state: FightState;
}

export interface OverlayBannerEvent {
	type: "overlaybanner";
	text: string;
	color: number;
	durationMs: number;
}

export type DetectionEvent =
	| CaptureHealthEvent
	| TargetEvent
	| TargetLostEvent
	| BossTimerEvent
	| EnrageEvent
	| ChatLineEvent
	| ChatMatchEvent
	| DebuffEvent
	| SpecialObservedEvent
	| ResyncEvent
	| FormSelectEvent
	| ForecastEvent
	| ExperimentalEvent
	| ExperimentalBudgetEvent
	| ExperimentalFixtureEvent
	| DetectorStatusEvent
	| AlertEvent
	| DemoAssertionEvent
	| FightStateEvent
	| OverlayBannerEvent;
export type DetectionEventType = DetectionEvent["type"];
type EventListener = (event: DetectionEvent) => void;

const listeners = new Set<EventListener>();

export function onAny(listener: EventListener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function emit<E extends DetectionEvent>(event: E): void {
	for (const listener of [...listeners]) {
		try {
			listener(event);
		} catch {
			// A UI subscriber must not interrupt capture or the next subscriber.
		}
	}
}

export function on<K extends DetectionEventType>(
	type: K,
	listener: (event: Extract<DetectionEvent, { type: K }>) => void
): () => void {
	const wrapped: EventListener = (event) => {
		if (event.type === type) {
			listener(event as Extract<DetectionEvent, { type: K }>);
		}
	};
	return onAny(wrapped);
}
