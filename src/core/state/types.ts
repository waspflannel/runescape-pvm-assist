import type { BossId, Path, PhaseNumber } from "../../encounters/types";

export interface PhaseSplit {
	phase: PhaseNumber;
	seconds: number;
}

export interface KillSummary {
	boss: BossId;
	durationSeconds: number;
	splits: PhaseSplit[];
	completedAt: number;
}

export interface IdleFightState {
	status: "idle";
	lastKill: KillSummary | null;
}

export interface ActiveFightState {
	status: "active";
	boss: BossId;
	phase: PhaseNumber;
	phaseSource: "ocr" | "estimated";
	path: Path | null;
	bossHp: number | null;
	enrage: number | null;
	startedAt: number;
	phaseStartedAt: Array<number | null>;
	splits: PhaseSplit[];
	bossTimerSeconds: number | null;
}

export type FightState = IdleFightState | ActiveFightState;
