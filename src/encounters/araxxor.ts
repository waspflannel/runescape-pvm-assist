import type { EncounterDefinition } from "./types";

/**
 * Encounter facts live here so engine modules stay reusable. Values marked
 * unverified are sourced from the design reference and need an in-game review.
 */
export const araxxorEncounter: EncounterDefinition = {
	initialBoss: "araxxor",
	bosses: [
		{ id: "araxxor", name: "Araxxor", maxHp: 100000, unverified: true },
		{ id: "araxxi", name: "Araxxi", maxHp: 100000, unverified: true }
	],
	phases: [
		{ id: 1, displayName: "P1", boss: "araxxor", entryCondition: "fight start" },
		{ id: 2, displayName: "P2", boss: "araxxor", entryCondition: "path transition" },
		{ id: 3, displayName: "P3", boss: "araxxor", entryCondition: "path complete" },
		{ id: 4, displayName: "P4", boss: "araxxi", entryCondition: "Araxxor defeated" }
	],
	thresholds: [
		{ boss: "araxxi", hp: 50000, message: "Rage ramp begins", unverified: true },
		{ boss: "araxxi", hp: 25000, message: "Rage spike — finish fast", unverified: true }
	],
	paths: ["minions", "acid", "darkness"],
	dailyClosedPathRotation: ["minions", "acid", "darkness"],
	specials: [
		{ id: "cleave", phases: [1, 2, 3], forms: ["melee"], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Move 2+ tiles away", unverified: true },
		{ id: "cocoon", phases: [1, 2, 3, 4], responseText: "Spam click out; pre-cast Freedom", unverified: true },
		{ id: "web-shield", phases: [1, 2, 3], responseText: "Stop attacking", unverified: true },
		{ id: "egg-spawn", phases: [1, 2, 3, 4], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Move away from eggs", unverified: true },
		{ id: "acidic-spider", phases: [2, 3], paths: ["acid"], responseText: "Surge away or kill it", unverified: true },
		{ id: "minion-wave", phases: [2, 3], paths: ["minions"], responseText: "Kill Mirrorback first", unverified: true },
		{ id: "darkness", phases: [2, 3], paths: ["darkness"], responseText: "Stay in the light", unverified: true },
		{ id: "instakill-swipe", phases: [2], paths: ["acid"], responseText: "Barricade or Surge off", unverified: true },
		{ id: "putrid-acid", phases: [4], responseText: "Sidestep on impact", unverified: true },
		{ id: "prayer-pressure", phases: [4], responseText: "Use the matching deflect prayer", unverified: true }
	],
	chatPatterns: [
		{ id: "darkness-message", match: "plunges the area into temporary darkness", unverified: true }
	],
	estimation: {
		nearZeroHp: 1000,
		reboundHp: 3000,
		abandonAfterMs: 30000
	}
};
