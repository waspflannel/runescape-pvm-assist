export type BossId = string;
export type Path = "minions" | "acid" | "darkness";
export type PhaseNumber = 1 | 2 | 3 | 4;

export interface BossIdentity {
	id: BossId;
	name: string;
	maxHp: number;
	unverified?: boolean;
}

export interface PhaseDefinition {
	id: PhaseNumber;
	displayName: string;
	boss: BossId;
	entryCondition: string;
}

export interface HpThreshold {
	boss: BossId;
	hp: number;
	message: string;
	unverified?: boolean;
}

export interface SpecialDefinition {
	id: string;
	phases: PhaseNumber[];
	paths?: Path[];
	forms?: string[];
	cadence?: { minAutos: number; maxAutos: number };
	responseText: string;
	unverified?: boolean;
}

export interface ChatPatternDefinition {
	id: string;
	match: string;
	unverified?: boolean;
}

export interface EncounterDefinition {
	initialBoss: BossId;
	bosses: BossIdentity[];
	phases: PhaseDefinition[];
	thresholds: HpThreshold[];
	paths: Path[];
	dailyClosedPathRotation: Path[];
	specials: SpecialDefinition[];
	chatPatterns: ChatPatternDefinition[];
	estimation: {
		nearZeroHp: number;
		reboundHp: number;
		abandonAfterMs: number;
	};
}
