import type { EncounterDefinition, PhaseNumber, SpecialForm, SpecialDefinition } from "../../encounters/types";
import type {
	DetectionEvent,
	ForecastCandidate,
	ForecastConfidence,
	ForecastEvent,
	SpecialObservedEvent
} from "../events";
import type { FightState, ActiveFightState } from "./types";

const GAME_TICK_MS = 600;

interface Anchor {
	specialId: string | null;
	at: number;
	source: SpecialObservedEvent["source"];
}

function sameOutput(left: ForecastEvent | null, right: ForecastEvent): boolean {
	if (!left) {
		return false;
	}
	return JSON.stringify({ ...left, at: 0 }) === JSON.stringify({ ...right, at: 0 });
}

export interface ForecastState {
	form: SpecialForm | null;
	lastSpecial: ForecastEvent["lastSpecial"];
	confidence: ForecastConfidence;
	autosSince: number;
	candidates: ForecastCandidate[];
	awaitingTag: boolean;
}

/**
 * Pure cadence model. It knows nothing about Alt1 or the DOM; integrations feed
 * it fight snapshots and positive special observations, then publish its result.
 */
export class Forecaster {
	private fight: FightState = { status: "idle", lastKill: null };
	private anchor: Anchor | null = null;
	private startedAt: number | null = null;
	private resyncUntil: number | null = null;
	private form: SpecialForm | null = null;
	private lastOutput: ForecastEvent | null = null;

	constructor(private readonly encounter: EncounterDefinition) {}

	getState(at = Date.now()): ForecastState {
		const output = this.build(at);
		return {
			form: this.form,
			lastSpecial: output.lastSpecial,
			confidence: output.confidence,
			autosSince: output.autosSince,
			candidates: output.candidates,
			awaitingTag: output.awaitingTag
		};
	}

	consume(event: DetectionEvent, fight: FightState, at: number): ForecastEvent | null {
		this.syncFight(fight, at);
		if (event.type === "fightstate") {
			return this.publish(at);
		}
		if (fight.status !== "active") {
			return null;
		}
		if (event.type === "specialobserved") {
			this.anchor = { specialId: event.specialId, at: event.at, source: event.source };
			this.resyncUntil = null;
			this.inferForm(event.specialId);
			return this.publish(at);
		}
		if (event.type === "resync") {
			this.anchor = { specialId: null, at: event.at, source: "resynced" };
			this.resyncUntil = event.at + 5000;
			return this.publish(at);
		}
		return null;
	}

	tick(fight: FightState, at: number): ForecastEvent | null {
		this.syncFight(fight, at);
		return fight.status === "active" ? this.publish(at) : null;
	}

	setForm(form: SpecialForm | null, fight: FightState, at: number): ForecastEvent | null {
		this.form = form;
		this.syncFight(fight, at);
		return fight.status === "active" ? this.publish(at) : null;
	}

	private syncFight(next: FightState, at: number): void {
		const startedNewFight = this.fight.status !== "active" && next.status === "active";
		const endedFight = this.fight.status === "active" && next.status !== "active";
		this.fight = next;
		if (startedNewFight) {
			this.startedAt = next.startedAt;
			this.anchor = null;
			this.resyncUntil = null;
		}
		if (endedFight) {
			this.startedAt = null;
			this.anchor = null;
			this.resyncUntil = null;
		}
		if (this.resyncUntil !== null && at >= this.resyncUntil) {
			this.resyncUntil = null;
		}
	}

	private build(at: number): ForecastEvent {
		if (this.fight.status !== "active") {
			return {
				type: "forecast",
				active: false,
				form: this.form,
				candidates: [],
				confidence: "guess",
				autosSince: 0,
				lastSpecial: null,
				awaitingTag: false,
				at
			};
		}
		const active = this.fight;
		const intervalTicks = this.encounter.forecaster.autoAttackIntervalTicks[active.phase] ?? 4;
		const intervalMs = intervalTicks * GAME_TICK_MS;
		const anchorAt = this.anchor?.at ?? this.startedAt ?? at;
		const autosSince = Math.max(0, Math.floor((at - anchorAt) / intervalMs));
		const cadenceWindow = this.anchor?.specialId
			? this.cadenceFor(this.anchor.specialId)
			: { minAutos: this.encounter.forecaster.defaultCadenceAutos.min, maxAutos: this.encounter.forecaster.defaultCadenceAutos.max };
		const cycles = autosSince / Math.max(1, cadenceWindow.maxAutos);
		let confidence: ForecastConfidence = "guess";
		if (this.anchor && cycles < 2) {
			confidence = this.anchor.source === "detected" && cycles < 1 ? "certain" : "likely";
		}
		if (!this.form && confidence === "certain") {
			confidence = "likely";
		}
		const candidates = this.candidates(active, autosSince, intervalMs);
		return {
			type: "forecast",
			active: true,
			form: this.form,
			candidates,
			confidence,
			autosSince,
			lastSpecial: this.anchor?.specialId ? { specialId: this.anchor.specialId, at: this.anchor.at, source: this.anchor.source } : null,
			awaitingTag: this.resyncUntil !== null && at < this.resyncUntil,
			at
		};
	}

	private candidates(active: ActiveFightState, autosSince: number, intervalMs: number): ForecastCandidate[] {
		return this.encounter.specials
			.filter((special) => this.isEligible(special, active))
			.filter((special) => active.phase > 3 || special.id !== this.anchor?.specialId)
			.map((special) => {
				const cadence = this.cadenceFor(special.id);
				const expected = Math.round((cadence.minAutos + cadence.maxAutos) / 2);
				const autosUntil = Math.max(0, expected - autosSince);
				return {
					specialId: special.id,
					label: special.displayName ?? special.id,
					autosUntil,
					secondsUntil: Number((autosUntil * intervalMs / 1000).toFixed(1)),
					responseText: special.responseText
				};
			})
			.sort((left, right) => left.autosUntil - right.autosUntil || left.label.localeCompare(right.label));
	}

	private isEligible(special: SpecialDefinition, active: ActiveFightState): boolean {
		if (!special.phases.includes(active.phase)) {
			return false;
		}
		if (active.path && special.paths && !special.paths.includes(active.path)) {
			return false;
		}
		if (this.form && special.forms && !special.forms.includes(this.form)) {
			return false;
		}
		return true;
	}

	private cadenceFor(specialId: string): { minAutos: number; maxAutos: number } {
		const special = this.encounter.specials.find((candidate) => candidate.id === specialId);
		return special?.cadence ?? {
			minAutos: this.encounter.forecaster.defaultCadenceAutos.min,
			maxAutos: this.encounter.forecaster.defaultCadenceAutos.max
		};
	}

	private inferForm(specialId: string): void {
		if (this.form) {
			return;
		}
		const special = this.encounter.specials.find((candidate) => candidate.id === specialId);
		if (special?.forms?.length === 1) {
			this.form = special.forms[0] ?? null;
		}
	}

	private publish(at: number): ForecastEvent | null {
		const next = this.build(at);
		if (sameOutput(this.lastOutput, next)) {
			return null;
		}
		this.lastOutput = next;
		return next;
	}
}

export function meetsPreCallConfidence(confidence: ForecastConfidence): boolean {
	return confidence !== "guess";
}
