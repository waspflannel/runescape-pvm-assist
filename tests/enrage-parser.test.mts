import assert from "node:assert/strict";
import { parseEnrageText, validateEnrageRead } from "../src/core/detectors/enrage-parser.ts";

assert.deepEqual(parseEnrageText("P2 125%"), { phase: 2, enrage: 125 });
assert.deepEqual(parseEnrageText("Phase 4 — 3000"), { phase: 4, enrage: 3000 });
assert.equal(parseEnrageText("garbled text"), null);
assert.deepEqual(validateEnrageRead({ phase: 1, enrage: 50 }, { phase: 2, enrage: 75 }), { accepted: true });
assert.deepEqual(validateEnrageRead({ phase: 2, enrage: 75 }, { phase: 1, enrage: 80 }), { accepted: false, reason: "phase-regressed" });
assert.deepEqual(validateEnrageRead({ phase: 2, enrage: 75 }, { phase: 2, enrage: 50 }), { accepted: false, reason: "enrage-decreased" });

console.log("Phase 1 enrage parser tests passed.");
