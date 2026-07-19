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
	path?: Path;
	specialId?: string;
	unverified?: boolean;
}

export type AlertTier = "info" | "act";

export type AlertTrigger =
	| { type: "chatmatch"; patternId: string }
	| { type: "debuff"; debuffId: string; active?: boolean }
	| { type: "state"; condition: "phase-change" | "threshold"; thresholdHp?: number; boss?: BossId };

export interface AlertDefinition {
	id: string;
	tier: AlertTier;
	windowText: string;
	overlayText: string;
	audioClip: string;
	cooldownMs: number;
	enabledDefault: boolean;
	trigger: AlertTrigger;
	/** Wiki or review-session fact; keep this visible until in-game evidence replaces it. */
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
	alerts: AlertDefinition[];
	estimation: {
		nearZeroHp: number;
		reboundHp: number;
		abandonAfterMs: number;
	};
}
