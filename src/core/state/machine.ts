import { emit, on as onEvent, type BossTimerEvent, type ChatMatchEvent, type EnrageEvent, type TargetEvent } from "../events";
import type { EncounterDefinition, BossId, PhaseNumber } from "../../encounters/types";
import type { ActiveFightState, FightState, KillSummary, PhaseSplit } from "./types";

type Clock = () => number;

function normalizeName(name: string): string {
	return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function sameState(left: FightState, right: FightState): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}

function clampHp(hp: number): number {
	return Number.isFinite(hp) ? Math.max(0, Math.round(hp)) : 0;
}

export interface FightStateMachineOptions {
	clock?: Clock;
	abandonAfterMs?: number;
}

export class FightStateMachine {
	private readonly clock: Clock;
	private readonly abandonAfterMs: number;
	private readonly finalPhase: PhaseNumber;
	private state: FightState = { status: "idle", lastKill: null };
	private lastKill: KillSummary | null = null;
	private lostSince: number | null = null;
	private unsubscribers: Array<() => void> = [];

	constructor(private readonly encounter: EncounterDefinition, options: FightStateMachineOptions = {}) {
		this.clock = options.clock ?? (() => Date.now());
		this.abandonAfterMs = options.abandonAfterMs ?? encounter.estimation.abandonAfterMs;
		this.finalPhase = encounter.phases.reduce<PhaseNumber>((latest, phase) => phase.id > latest ? phase.id : latest, encounter.phases[0]?.id ?? 1);
	}

	connect(): void {
		if (this.unsubscribers.length > 0) {
			return;
		}
		this.unsubscribers = [
			onEvent("target", (event) => this.consume(event)),
			onEvent("targetlost", () => this.consume({ type: "targetlost" })),
			onEvent("bosstimer", (event) => this.consume(event)),
			onEvent("enrage", (event) => this.consume(event)),
			onEvent("chatmatch", (event) => this.consume(event)),
			onEvent("capturehealth", () => this.tick())
		];
		emit({ type: "fightstate", state: this.getState() });
	}

	disconnect(): void {
		for (const unsubscribe of this.unsubscribers) {
			unsubscribe();
		}
		this.unsubscribers = [];
	}

	getState(): FightState {
		if (this.state.status === "idle") {
			return { ...this.state, lastKill: this.state.lastKill ? { ...this.state.lastKill, splits: [...this.state.lastKill.splits] } : null };
		}
		return {
			...this.state,
			phaseStartedAt: [...this.state.phaseStartedAt],
			splits: this.state.splits.map((split) => ({ ...split }))
		};
	}

	consume(event: TargetEvent | BossTimerEvent | EnrageEvent | ChatMatchEvent | { type: "targetlost" }, at = this.clock()): void {
		this.tick(at);
		if (event.type === "target") {
			this.consumeTarget(event, at);
		} else if (event.type === "targetlost") {
			this.consumeTargetLost(at);
		} else if (event.type === "bosstimer") {
			this.consumeTimer(event, at);
		} else if (event.type === "chatmatch") {
			this.consumeChatMatch(event);
		} else {
			this.consumeEnrage(event, at);
		}
	}

	private consumeChatMatch(event: ChatMatchEvent): void {
		if (this.state.status !== "active") {
			return;
		}
		const pattern = this.encounter.chatPatterns.find((candidate) => candidate.id === event.patternId);
		if (pattern?.path && this.state.path !== pattern.path) {
			this.commit({ ...this.state, path: pattern.path });
		}
	}

	tick(at = this.clock()): void {
		if (this.state.status === "active" && this.lostSince !== null && at - this.lostSince >= this.abandonAfterMs) {
			this.lostSince = null;
			this.commit({ status: "idle", lastKill: this.lastKill ? { ...this.lastKill, splits: [...this.lastKill.splits] } : null });
		}
	}

	private consumeTarget(event: TargetEvent, at: number): void {
		const identity = this.findBoss(event.name);
		if (!identity) {
			return;
		}
		this.lostSince = null;
		if (this.state.status === "idle") {
			this.startFight(identity.id, clampHp(event.hp), at);
			return;
		}

		const current = this.state;
		const previousHp = current.boss === identity.id ? current.bossHp : null;
		let next: ActiveFightState = {
			...current,
			boss: identity.id,
			bossHp: clampHp(event.hp),
			phase: current.phase,
			phaseSource: current.phaseSource,
			phaseStartedAt: [...current.phaseStartedAt],
			splits: current.splits.map((split) => ({ ...split }))
		};

		const finalBoss = this.encounter.phases.find((phase) => phase.id === this.finalPhase)?.boss;
		if (identity.id === finalBoss && next.boss !== current.boss) {
			next = this.advancePhase(next, this.finalPhase, "estimated", at);
		}
		if (identity.id === finalBoss && next.bossHp !== null && next.bossHp === 0) {
			this.finishFight(next, at);
			return;
		}

		const rebound = previousHp !== null
			&& previousHp <= this.encounter.estimation.nearZeroHp
			&& next.bossHp !== null
			&& next.bossHp >= this.encounter.estimation.reboundHp;
		if (identity.id === current.boss && rebound && current.phase < this.finalPhase - 1) {
			next = this.advancePhase(next, (current.phase + 1) as PhaseNumber, "estimated", at);
		}
		this.commit(next);
	}

	private consumeTargetLost(at: number): void {
		if (this.state.status === "active" && this.lostSince === null) {
			this.lostSince = at;
		}
	}

	private consumeTimer(event: BossTimerEvent, at: number): void {
		if (this.state.status === "idle" && event.running) {
			this.startFight(this.encounter.initialBoss, null, at);
		}
		if (this.state.status === "active") {
			this.commit({ ...this.state, bossTimerSeconds: event.running ? event.seconds : null });
		}
	}

	private consumeEnrage(event: EnrageEvent, at: number): void {
		if (this.state.status !== "active" || event.phase < this.state.phase) {
			return;
		}
		let next: ActiveFightState = {
			...this.state,
			enrage: event.enrage,
			phaseSource: "ocr",
			phaseStartedAt: [...this.state.phaseStartedAt],
			splits: this.state.splits.map((split) => ({ ...split }))
		};
		if (event.phase > this.state.phase) {
			next = this.advancePhase(next, event.phase, "ocr", at);
		}
		this.commit(next);
	}

	private startFight(boss: BossId, hp: number | null, at: number): void {
		const phase = this.initialPhaseForBoss(boss);
		this.lostSince = null;
		this.commit({
			status: "active",
			boss,
			phase,
			phaseSource: "estimated",
			path: null,
			bossHp: hp,
			enrage: null,
			startedAt: at,
			phaseStartedAt: [at, null, null, null],
			splits: [],
			bossTimerSeconds: null
		});
	}

	private finishFight(state: ActiveFightState, at: number): void {
		const splits = [...state.splits, ...this.currentSplit(state, at)];
		this.lastKill = {
			boss: state.boss,
			durationSeconds: Math.max(0, (at - state.startedAt) / 1000),
			splits,
			completedAt: at
		};
		this.commit({
			status: "idle",
			lastKill: this.lastKill
		});
		this.lostSince = null;
	}

	private advancePhase(state: ActiveFightState, phase: PhaseNumber, source: "ocr" | "estimated", at: number): ActiveFightState {
		if (phase <= state.phase) {
			return { ...state, phaseSource: source };
		}
		const phaseStartedAt = [...state.phaseStartedAt];
		const splits = [...state.splits];
		for (let completed = state.phase; completed < phase; completed += 1) {
			const started = phaseStartedAt[completed - 1] ?? state.startedAt;
			splits.push({ phase: completed as PhaseNumber, seconds: Math.max(0, (at - started) / 1000) });
			phaseStartedAt[completed] = at;
		}
		return { ...state, phase, phaseSource: source, phaseStartedAt, splits };
	}

	private currentSplit(state: ActiveFightState, at: number): PhaseSplit[] {
		const started = state.phaseStartedAt[state.phase - 1] ?? state.startedAt;
		return [{ phase: state.phase, seconds: Math.max(0, (at - started) / 1000) }];
	}

	private initialPhaseForBoss(boss: BossId): PhaseNumber {
		const phase = this.encounter.phases.find((definition) => definition.boss === boss);
		return phase?.id ?? 1;
	}

	private findBoss(name: string): { id: BossId; name: string } | null {
		const normalized = normalizeName(name);
		const exact = this.encounter.bosses.find((boss) => normalizeName(boss.name) === normalized);
		if (exact) {
			return exact;
		}
		return this.encounter.bosses.find((boss) => normalized.includes(normalizeName(boss.name))) ?? null;
	}

	private commit(next: FightState): void {
		if (sameState(this.state, next)) {
			return;
		}
		this.state = next;
		emit({ type: "fightstate", state: this.getState() });
	}
}
