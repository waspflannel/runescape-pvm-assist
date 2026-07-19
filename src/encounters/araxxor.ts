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
		{ id: "cleave", displayName: "Cleave", phases: [1, 2, 3], forms: ["melee"], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Move 2+ tiles away", unverified: true },
		{ id: "cocoon", displayName: "Cocoon", phases: [1, 2, 3, 4], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Spam click out; pre-cast Freedom", unverified: true },
		{ id: "web-shield", displayName: "Web shield", phases: [1, 2, 3], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Stop attacking", unverified: true },
		{ id: "egg-spawn", displayName: "Egg spawn", phases: [1, 2, 3, 4], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Move away from eggs", unverified: true },
		{ id: "acidic-spider", displayName: "Acidic spider", phases: [2, 3], paths: ["acid"], cadence: { minAutos: 6, maxAutos: 8 }, responseText: "Surge away or kill it", unverified: true },
		{ id: "minion-wave", displayName: "Minion wave", phases: [2, 3], paths: ["minions"], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Kill Mirrorback first", unverified: true },
		{ id: "darkness", displayName: "Darkness", phases: [2, 3], paths: ["darkness"], cadence: { minAutos: 6, maxAutos: 8 }, responseText: "Stay in the light", unverified: true },
		{ id: "instakill-swipe", displayName: "Instakill swipe", phases: [2], paths: ["acid"], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Barricade or Surge off", unverified: true },
		{ id: "putrid-acid", displayName: "Putrid acid", phases: [4], cadence: { minAutos: 5, maxAutos: 8 }, responseText: "Sidestep on impact", unverified: true },
		{ id: "prayer-pressure", displayName: "Prayer pressure", phases: [4], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "Use the matching deflect prayer", unverified: true }
	],
	chatPatterns: [
		{ id: "darkness-message", match: "plunges the area into temporary darkness", path: "darkness", specialId: "darkness", unverified: true }
	],
	alerts: [
		{
			id: "darkness",
			tier: "act",
			windowText: "Follow the light.",
			overlayText: "FOLLOW THE LIGHT",
			audioClip: "darkness",
			cooldownMs: 6000,
			enabledDefault: true,
			trigger: { type: "chatmatch", patternId: "darkness-message" },
			unverified: true
		},
		{
			id: "cocoon",
			tier: "act",
			windowText: "Spam click!",
			overlayText: "SPAM CLICK",
			audioClip: "cocoon",
			cooldownMs: 5000,
			enabledDefault: true,
			trigger: { type: "debuff", debuffId: "cocoon-stun", active: true },
			unverified: true
		},
		{
			id: "poison",
			tier: "info",
			windowText: "Poison active.",
			overlayText: "POISON",
			audioClip: "alert",
			cooldownMs: 8000,
			enabledDefault: true,
			trigger: { type: "debuff", debuffId: "poison", active: true },
			unverified: true
		},
		{
			id: "phase-change",
			tier: "info",
			windowText: "Phase {phase}.",
			overlayText: "PHASE {phase}",
			audioClip: "phase",
			cooldownMs: 1000,
			enabledDefault: true,
			trigger: { type: "state", condition: "phase-change" }
		},
		{
			id: "threshold-50",
			tier: "act",
			windowText: "Rage ramp begins.",
			overlayText: "RAGE RAMP BEGINS",
			audioClip: "threshold-50",
			cooldownMs: 10000,
			enabledDefault: true,
			trigger: { type: "state", condition: "threshold", boss: "araxxi", thresholdHp: 50000 },
			unverified: true
		},
		{
			id: "threshold-25",
			tier: "act",
			windowText: "Rage spike — finish fast.",
			overlayText: "FINISH FAST",
			audioClip: "threshold-25",
			cooldownMs: 10000,
			enabledDefault: true,
			trigger: { type: "state", condition: "threshold", boss: "araxxi", thresholdHp: 25000 },
			unverified: true
		},
		{
			id: "cocoon-soon",
			tier: "info",
			windowText: "Cocoon soon — Freedom ready?",
			overlayText: "COCOON SOON",
			audioClip: "alert",
			cooldownMs: 2500,
			enabledDefault: true,
			trigger: { type: "forecast", specialId: "cocoon", thresholdAutos: 1 },
			unverified: true
		},
		{
			id: "cocoon-soon-act",
			tier: "act",
			windowText: "Cocoon imminent — Freedom now.",
			overlayText: "FREEDOM NOW",
			audioClip: "cocoon",
			cooldownMs: 2500,
			enabledDefault: false,
			trigger: { type: "forecast", specialId: "cocoon", thresholdAutos: 1 },
			unverified: true
		},
		{
			id: "web-shield-stop",
			tier: "act",
			windowText: "Stop attacking.",
			overlayText: "STOP ATTACKING",
			audioClip: "alert",
			cooldownMs: 5000,
			enabledDefault: false,
			experimental: true,
			trigger: { type: "experimental", featureId: "web-shield", state: "detected" },
			unverified: true
		},
		{
			id: "web-shield-clear",
			tier: "info",
			windowText: "Shield down.",
			overlayText: "SHIELD DOWN",
			audioClip: "alert",
			cooldownMs: 2500,
			enabledDefault: false,
			experimental: true,
			trigger: { type: "experimental", featureId: "web-shield", state: "cleared" },
			unverified: true
		},
		{
			id: "web-shield-disabled",
			tier: "info",
			windowText: "Web-shield detection disabled: confidence is too low.",
			overlayText: "EXPERIMENTAL DISABLED",
			audioClip: "alert",
			cooldownMs: 10000,
			enabledDefault: true,
			experimental: true,
			trigger: { type: "experimental", featureId: "web-shield", state: "disabled" },
			unverified: true
		},
		{
			id: "acidic-spider-surge",
			tier: "act",
			windowText: "Acidic spider: surge away or kill it.",
			overlayText: "SURGE AWAY",
			audioClip: "alert",
			cooldownMs: 5000,
			enabledDefault: false,
			experimental: true,
			trigger: { type: "experimental", featureId: "acidic-spider", state: "detected" },
			unverified: true
		},
		{
			id: "acidic-spider-disabled",
			tier: "info",
			windowText: "Acidic-spider detection disabled: confidence is too low.",
			overlayText: "EXPERIMENTAL DISABLED",
			audioClip: "alert",
			cooldownMs: 10000,
			enabledDefault: true,
			experimental: true,
			trigger: { type: "experimental", featureId: "acidic-spider", state: "disabled" },
			unverified: true
		},
		{
			id: "prayer-mage",
			tier: "act",
			windowText: "Pray magic.",
			overlayText: "PRAY MAGE",
			audioClip: "alert",
			cooldownMs: 2500,
			enabledDefault: false,
			experimental: true,
			trigger: { type: "experimental", featureId: "prayer-spike", state: "detected", specialId: "prayer-mage" },
			unverified: true
		},
		{
			id: "prayer-range",
			tier: "act",
			windowText: "Pray ranged.",
			overlayText: "PRAY RANGE",
			audioClip: "alert",
			cooldownMs: 2500,
			enabledDefault: false,
			experimental: true,
			trigger: { type: "experimental", featureId: "prayer-spike", state: "detected", specialId: "prayer-range" },
			unverified: true
		},
		{
			id: "prayer-spike-disabled",
			tier: "info",
			windowText: "Prayer-spike detection disabled: confidence is too low.",
			overlayText: "EXPERIMENTAL DISABLED",
			audioClip: "alert",
			cooldownMs: 10000,
			enabledDefault: true,
			experimental: true,
			trigger: { type: "experimental", featureId: "prayer-spike", state: "disabled" },
			unverified: true
		}
	],
	forecaster: {
		defaultCadenceAutos: { min: 4, max: 7 },
		autoAttackIntervalTicks: { 1: 4, 2: 4, 3: 3, 4: 4 }
	},
	estimation: {
		nearZeroHp: 1000,
		reboundHp: 3000,
		abandonAfterMs: 30000
	}
};
