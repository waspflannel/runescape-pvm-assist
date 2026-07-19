import assert from "node:assert/strict";
import { ExperimentalFramework } from "../src/core/experimental.ts";
import { createExperimentalFeatures } from "../src/core/experimental-detectors.ts";

const framework = new ExperimentalFramework({ budgetMs: 2, isEnabled: () => true });
for (const feature of createExperimentalFeatures()) framework.register(feature);
framework.startFight();

const events = [];
for (let frame = 1; frame <= 20; frame += 1) {
	const lowConfidence = frame >= 10;
	events.push(...framework.runFrame({
		kind: "experimental-fixture",
		webShieldPresent: !lowConfidence,
		webShieldQuality: lowConfidence ? 0.1 : 0.95,
		acidSpiderPresent: true,
		acidSpiderQuality: 0.9,
		acidPercent: 64,
		prayerKind: "mage",
		prayerQuality: 0.95,
		costMs: frame === 4 ? 3 : 0.1
	}, frame));
}

assert.ok(events.some((event) => event.type === "experimental" && event.featureId === "web-shield" && event.state === "detected"));
assert.ok(events.some((event) => event.type === "experimental" && event.featureId === "acidic-spider" && event.state === "detected"));
assert.ok(events.some((event) => event.type === "experimental" && event.featureId === "acid-readout" && event.state === "detected"));
assert.ok(events.some((event) => event.type === "experimental" && event.featureId === "prayer-spike" && event.specialId === "prayer-mage"));
assert.ok(events.some((event) => event.type === "experimental" && event.featureId === "web-shield" && event.state === "disabled"));
assert.ok(events.some((event) => event.type === "experimentalbudget" && event.totalMs > 2));

framework.endFight();
framework.startFight();
const rearmed = [];
for (let frame = 1; frame <= 4; frame += 1) {
	rearmed.push(...framework.runFrame({ kind: "experimental-fixture", webShieldPresent: true, webShieldQuality: 0.95 }, frame));
}
assert.ok(rearmed.some((event) => event.type === "experimental" && event.featureId === "web-shield" && event.state === "detected"));

console.log("Phase 4 experimental framework tests passed.");
