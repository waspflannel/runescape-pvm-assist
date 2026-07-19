import type { PhaseNumber } from "../../encounters/types";

export interface ParsedEnrage {
	phase: PhaseNumber;
	enrage: number;
}

export type EnrageDropReason = "phase-regressed" | "enrage-decreased";

function asPhase(value: number | undefined): PhaseNumber | null {
	return value === 1 || value === 2 || value === 3 || value === 4 ? value : null;
}

export function parseEnrageText(rawText: string): ParsedEnrage | null {
	const numbers = [...rawText.matchAll(/\d{1,4}/g)].map((match) => Number(match[0]));
	const phaseMatch = rawText.match(/(?:phase\s*|p\s*)([1-4])\b/i);
	const phase = asPhase(phaseMatch ? Number(phaseMatch[1]) : numbers.find((value) => value >= 1 && value <= 4));
	if (phase === null) {
		return null;
	}

	const enrage = numbers.find((value) => value !== phase && value >= 0 && value <= 4000);
	return enrage === undefined ? null : { phase, enrage };
}

export function validateEnrageRead(previous: ParsedEnrage | null, next: ParsedEnrage): { accepted: true } | { accepted: false; reason: EnrageDropReason } {
	if (previous && next.phase < previous.phase) {
		return { accepted: false, reason: "phase-regressed" };
	}
	if (previous && next.enrage < previous.enrage) {
		return { accepted: false, reason: "enrage-decreased" };
	}
	return { accepted: true };
}
