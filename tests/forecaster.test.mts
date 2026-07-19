import assert from "node:assert/strict";
import { Forecaster, meetsPreCallConfidence } from "../src/core/state/forecaster.ts";
import type { EncounterDefinition } from "../src/encounters/types.ts";
import type { ActiveFightState } from "../src/core/state/types.ts";

const active: ActiveFightState = {
	status: "active",
	boss: "araxxor",
	phase: 1,
	phaseSource: "estimated",
	path: null,
	bossHp: 100000,
	enrage: null,
	startedAt: 0,
	phaseStartedAt: [0, null, null, null],
	splits: [],
	bossTimerSeconds: null
};

const encounter: EncounterDefinition = {
	initialBoss: "araxxor",
	bosses: [{ id: "araxxor", name: "Araxxor", maxHp: 100000 }],
	phases: [1, 2, 3, 4].map((id) => ({ id: id as 1 | 2 | 3 | 4, displayName: `P${id}`, boss: id === 4 ? "araxxi" : "araxxor", entryCondition: "test" })),
	thresholds: [],
	paths: ["minions", "acid", "darkness"],
	dailyClosedPathRotation: ["minions", "acid", "darkness"],
	specials: [
		{ id: "cleave", displayName: "Cleave", phases: [1, 2, 3], forms: ["melee"], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "move" },
		{ id: "cocoon", displayName: "Cocoon", phases: [1, 2, 3, 4], cadence: { minAutos: 4, maxAutos: 7 }, responseText: "click" }
	],
	chatPatterns: [],
	alerts: [],
	forecaster: { defaultCadenceAutos: { min: 4, max: 7 }, autoAttackIntervalTicks: { 1: 4, 2: 4, 3: 3, 4: 4 } },
	estimation: { nearZeroHp: 1000, reboundHp: 3000, abandonAfterMs: 30000 }
};

const model = new Forecaster(encounter);
model.consume({ type: "fightstate", state: active }, active, 0);
model.setForm("melee", active, 0);
const anchored = model.consume({ type: "specialobserved", specialId: "cleave", source: "detected", at: 0 }, active, 0);
assert.equal(anchored?.confidence, "certain");
assert.ok(anchored?.candidates.every((candidate) => candidate.specialId !== "cleave"), "never-repeat should exclude the observed special");

const resync = model.consume({ type: "resync", at: 1000 }, active, 1000);
assert.equal(resync?.confidence, "likely");
assert.equal(resync?.awaitingTag, true);

const drifted = model.tick(active, 40000);
assert.equal(drifted?.confidence, "guess");
assert.equal(meetsPreCallConfidence("guess"), false);
assert.equal(meetsPreCallConfidence("likely"), true);

console.log("Phase 3 forecaster tests passed.");
