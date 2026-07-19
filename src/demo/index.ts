import { emit, on as onEvent, type DetectionEvent } from "../core/events";
import { setEnvironmentOverride, type EnvironmentSnapshot } from "../core/env";
import { settings } from "../core/settings";
import type { ExperimentalFixtureFrame } from "../core/experimental";
import { araxxorEncounter } from "../encounters/araxxor";

export interface DemoScriptEntry {
	atMs: number;
	event: DetectionEvent;
}

export type DemoScript = DemoScriptEntry[];
export type DemoEnvironmentMode = "live" | "no-pixel" | "no-overlay" | "not-linked" | "healthy";

const simulatedBase: EnvironmentSnapshot = {
	hasAlt1: true,
	alt1Version: "1.5.4 (simulated)",
	permissionPixel: true,
	permissionOverlay: true,
	rsLinked: true,
	rsScaling: 1
};

const environmentModes: Record<Exclude<DemoEnvironmentMode, "live">, Partial<EnvironmentSnapshot>> = {
	"no-pixel": { ...simulatedBase, permissionPixel: false },
	"no-overlay": { ...simulatedBase, permissionOverlay: false },
	"not-linked": { ...simulatedBase, rsLinked: false, rsScaling: null },
	healthy: simulatedBase
};

function healthEvents(untilMs: number): DemoScriptEntry[] {
	const entries: DemoScriptEntry[] = [];
	for (let atMs = 0; atMs <= untilMs; atMs += 500) {
		entries.push({
			atMs,
			event: {
				type: "capturehealth",
				fps: Number((4.7 + Math.sin(atMs / 1200) * 0.35).toFixed(1)),
				lastFrameMs: 13 + (atMs / 500) % 4 * 2
			}
		});
	}
	return entries;
}

export function createHealthDemoScript(): DemoScript {
	return healthEvents(7500);
}

export function createFullKillScript(): DemoScript {
	const firstBoss = araxxorEncounter.bosses[0].name;
	const finalBoss = araxxorEncounter.bosses[1].name;
	const events: DemoScriptEntry[] = [
		{ atMs: 0, event: { type: "target", name: firstBoss, hp: 100000 } },
		{ atMs: 250, event: { type: "bosstimer", running: true, seconds: 0 } },
		{ atMs: 1200, event: { type: "target", name: firstBoss, hp: 75000 } },
		{ atMs: 2300, event: { type: "enrage", phase: 1, enrage: 0 } },
		{ atMs: 3200, event: { type: "target", name: firstBoss, hp: 500 } },
		{ atMs: 3800, event: { type: "target", name: firstBoss, hp: 5000 } },
		{ atMs: 4300, event: { type: "enrage", phase: 2, enrage: 20 } },
		{ atMs: 5400, event: { type: "target", name: firstBoss, hp: 700 } },
		{ atMs: 6000, event: { type: "target", name: firstBoss, hp: 5000 } },
		{ atMs: 6600, event: { type: "enrage", phase: 3, enrage: 25 } },
		{ atMs: 7600, event: { type: "target", name: finalBoss, hp: 100000 } },
		{ atMs: 8600, event: { type: "target", name: finalBoss, hp: 50000 } },
		{ atMs: 9600, event: { type: "target", name: finalBoss, hp: 25000 } },
		{ atMs: 10600, event: { type: "target", name: finalBoss, hp: 0 } }
	];
	for (let seconds = 1; seconds <= 10; seconds += 1) {
		events.push({ atMs: seconds * 1000, event: { type: "bosstimer", running: true, seconds } });
	}
	return [...events, ...healthEvents(11000)].sort((left, right) => left.atMs - right.atMs);
}

export function createAbandonedKillScript(): DemoScript {
	const firstBoss = araxxorEncounter.bosses[0].name;
	return [
		{ atMs: 0, event: { type: "target", name: firstBoss, hp: 100000 } },
		{ atMs: 500, event: { type: "bosstimer", running: true, seconds: 0 } },
		{ atMs: 1000, event: { type: "targetlost" } },
		{ atMs: 4500, event: { type: "capturehealth", fps: 4.9, lastFrameMs: 17 } }
	];
}

export function createMechanicsKillScript(): DemoScript {
	const events = createFullKillScript().filter((entry) => !(entry.event.type === "target" && entry.event.hp === 0));
	const finalBoss = araxxorEncounter.bosses[1].name;
	const mechanics: DemoScriptEntry[] = [
		{ atMs: 0, event: { type: "chatmatch", patternId: "darkness-message", raw: "pre-fight noise" } },
		{ atMs: 0, event: { type: "debuff", id: "cocoon-stun", active: true, confidence: 0.99 } },
		...events,
		{ atMs: 4700, event: { type: "chatmatch", patternId: "darkness-message", raw: "Araxxor plunges the area into temporary darkness!", specialId: "darkness" } },
		{ atMs: 5200, event: { type: "debuff", id: "cocoon-stun", active: true, confidence: 0.97 } },
		{ atMs: 5600, event: { type: "debuff", id: "cocoon-stun", active: false, confidence: 0.96 } },
		{ atMs: 6000, event: { type: "debuff", id: "poison", active: true, confidence: 0.94 } },
		{ atMs: 6200, event: { type: "debuff", id: "poison", active: false, confidence: 0.95 } },
		{ atMs: 10200, event: { type: "debuff", id: "cocoon-stun", active: true, confidence: 0.98 } },
		{ atMs: 11200, event: { type: "debuff", id: "cocoon-stun", active: true, confidence: 0.98 } },
		{ atMs: 12000, event: { type: "target", name: finalBoss, hp: 0 } }
	];
	return mechanics.sort((left, right) => left.atMs - right.atMs);
}

export function createForecastKillScript(): DemoScript {
	const events = createFullKillScript().filter((entry) => !(entry.event.type === "target" && entry.event.hp === 0));
	const finalBoss = araxxorEncounter.bosses[1].name;
	const forecastEvents: DemoScriptEntry[] = [
		...events,
		{ atMs: 1000, event: { type: "specialobserved", specialId: "cleave", source: "detected", at: 1000 } },
		{ atMs: 4500, event: { type: "resync", at: 4500 } },
		{ atMs: 5000, event: { type: "specialobserved", specialId: "cocoon", source: "tagged", at: 5000 } },
		{ atMs: 13000, event: { type: "forecast", active: true, form: "melee", candidates: [{ specialId: "cocoon", label: "Cocoon", autosUntil: 1, secondsUntil: 2.4, responseText: "Spam click out; pre-cast Freedom" }], confidence: "likely", autosSince: 5, lastSpecial: null, awaitingTag: false, at: 13000 } },
		{ atMs: 22000, event: { type: "target", name: finalBoss, hp: 0 } }
	];
	return [...forecastEvents, ...healthEvents(22000)].sort((left, right) => left.atMs - right.atMs);
}

function experimentalFixture(atMs: number, restarted = false): ExperimentalFixtureFrame {
	const lowConfidence = !restarted && atMs >= 1200 && atMs <= 2200;
	return {
		kind: "experimental-fixture",
		webShieldPresent: restarted || (!lowConfidence && atMs <= 800),
		webShieldQuality: lowConfidence ? 0.1 : 0.95,
		acidSpiderPresent: !lowConfidence,
		acidSpiderQuality: lowConfidence ? 0.1 : 0.9,
		acidPercent: 64,
		prayerKind: "mage",
		prayerQuality: 0.95,
		costMs: !restarted && atMs === 400 ? 3 : 0.1
	};
}

export function createExperimentalScript(): DemoScript {
	const firstBoss = araxxorEncounter.bosses[0].name;
	const finalBoss = araxxorEncounter.bosses[1].name;
	const events: DemoScriptEntry[] = [{ atMs: 0, event: { type: "target", name: firstBoss, hp: 100000 } }];
	for (let atMs = 100; atMs <= 2400; atMs += 100) {
		events.push({ atMs, event: { type: "experimentalfixture", frame: experimentalFixture(atMs), at: atMs } });
	}
	events.push(
		{ atMs: 4000, event: { type: "target", name: finalBoss, hp: 0 } },
		{ atMs: 5000, event: { type: "target", name: firstBoss, hp: 100000 } }
	);
	for (let atMs = 5100; atMs <= 5400; atMs += 100) {
		events.push({ atMs, event: { type: "experimentalfixture", frame: experimentalFixture(atMs, true), at: atMs } });
	}
	events.push({ atMs: 6500, event: { type: "target", name: finalBoss, hp: 0 } });
	return events;
}

export interface DemoDriverOptions {
	setTime?: (atMs: number) => void;
}

export class DemoDriver {
	private timers: ReturnType<typeof setTimeout>[] = [];
	private demoCleanup: (() => void) | null = null;

	constructor(private readonly options: DemoDriverOptions = {}) {}

	setEnvironmentMode(mode: DemoEnvironmentMode): void {
		setEnvironmentOverride(mode === "live" ? null : environmentModes[mode]);
	}

	start(script: DemoScript = createFullKillScript()): void {
		this.stop();
		this.options.setTime?.(0);
		for (const entry of script) {
			this.timers.push(setTimeout(() => {
				this.options.setTime?.(entry.atMs);
				emit(entry.event);
			}, entry.atMs));
		}
	}

	startHealth(): void {
		this.start(createHealthDemoScript());
	}

	startFullKill(): void {
		this.start(createFullKillScript());
	}

	startAbandoned(): void {
		this.start(createAbandonedKillScript());
	}

	startMechanicsKill(): void {
		this.start(createMechanicsKillScript());
		let fightStarted = false;
		let idleAlerts = 0;
		const alertCounts = new Map<string, number>();
		const unsubscribe = onEvent("fightstate", (event) => {
			fightStarted ||= event.state.status === "active";
		});
		const unsubscribeAlerts = onEvent("alert", (event) => {
			if (!fightStarted) {
				idleAlerts += 1;
			}
			alertCounts.set(event.alertId, (alertCounts.get(event.alertId) ?? 0) + 1);
		});
		this.demoCleanup = () => {
			unsubscribe();
			unsubscribeAlerts();
			this.demoCleanup = null;
		};
		const finish = setTimeout(() => {
			emit({ type: "demoassertion", name: "idle suppression", passed: idleAlerts === 0, detail: `${idleAlerts} alert(s) emitted before fight start` });
			emit({ type: "demoassertion", name: "darkness alert", passed: alertCounts.get("darkness") === 1, detail: `${alertCounts.get("darkness") ?? 0} dispatches` });
			emit({ type: "demoassertion", name: "cocoon cooldown", passed: alertCounts.get("cocoon") === 2, detail: `${alertCounts.get("cocoon") ?? 0} dispatches from three trigger attempts` });
			emit({ type: "demoassertion", name: "poison info alert", passed: alertCounts.get("poison") === 1, detail: `${alertCounts.get("poison") ?? 0} dispatches` });
			this.demoCleanup?.();
		}, 12400);
		this.timers.push(finish);
	}

	startForecastKill(): void {
		this.start(createForecastKillScript());
		let sawCertain = false;
		let sawLikely = false;
		let sawGuess = false;
		let sawNeverRepeat = false;
		let sawResync = false;
		let sawPreCallWindow = false;
		let lowestCocoonAutos = Number.POSITIVE_INFINITY;
		let preCallConfidence = "none";
		let preCallCount = 0;
		let actPreCallCount = 0;
		const unsubscribeForecast = onEvent("forecast", (event) => {
			if (event.confidence === "certain") sawCertain = true;
			if (event.confidence === "likely") sawLikely = true;
			if (event.confidence === "guess") sawGuess = true;
			if (event.awaitingTag) sawResync = true;
			if (event.lastSpecial?.specialId === "cocoon" && !event.candidates.some((candidate) => candidate.specialId === "cocoon")) {
				sawNeverRepeat = true;
			}
			const cocoon = event.candidates.find((candidate) => candidate.specialId === "cocoon");
			if (cocoon) lowestCocoonAutos = Math.min(lowestCocoonAutos, cocoon.autosUntil);
			if (cocoon && cocoon.autosUntil <= 1) preCallConfidence = event.confidence;
			if (cocoon && cocoon.autosUntil <= 1 && event.confidence !== "guess") {
				sawPreCallWindow = true;
			}
		});
		const unsubscribeAlerts = onEvent("alert", (event) => {
			if (event.alertId === "cocoon-soon") preCallCount += 1;
			if (event.alertId === "cocoon-soon-act") actPreCallCount += 1;
		});
		this.demoCleanup = () => {
			unsubscribeForecast();
			unsubscribeAlerts();
			this.demoCleanup = null;
		};
		const finish = setTimeout(() => {
			emit({ type: "demoassertion", name: "certain anchor", passed: sawCertain, detail: sawCertain ? "positive detection anchored the model" : "no certain forecast observed" });
			emit({ type: "demoassertion", name: "resync confidence", passed: sawLikely && sawResync, detail: `${sawLikely ? "likely" : "no likely"}; ${sawResync ? "tag strip shown" : "no tag strip"}` });
			emit({ type: "demoassertion", name: "never-repeat", passed: sawNeverRepeat, detail: sawNeverRepeat ? "cocoon excluded after tagged anchor" : "anchor was not excluded" });
			emit({ type: "demoassertion", name: "guess degradation", passed: sawGuess, detail: sawGuess ? "forecast de-emphasized after drift" : "confidence did not reach guess" });
			emit({ type: "demoassertion", name: "info pre-call", passed: preCallCount > 0, detail: `${preCallCount} dispatches; model window ${sawPreCallWindow ? "observed" : "missing"}; lowest cocoon ETA ${Number.isFinite(lowestCocoonAutos) ? lowestCocoonAutos : "none"}; confidence ${preCallConfidence}` });
			emit({ type: "demoassertion", name: "act pre-call blocked at guess", passed: actPreCallCount === 0, detail: `${actPreCallCount} act-tier forecast dispatches` });
			this.demoCleanup?.();
		}, 22400);
		this.timers.push(finish);
	}

	startExperimental(): void {
		const previousToggles = { ...settings.get().experimentalToggles };
		this.start(createExperimentalScript());
		settings.set("experimentalToggles", {
			...previousToggles,
			"web-shield": true,
			"acidic-spider": true,
			"acid-readout": true,
			"prayer-spike": true
		});
		let sawWeb = false;
		let sawAcid = false;
		let sawPrayer = false;
		let sawWebDisabled = false;
		let sawBudgetDecimation = false;
		let activeFightCount = 0;
		let sawWebRearmed = false;
		const unsubscribeState = onEvent("fightstate", (event) => {
			if (event.state.status === "active") activeFightCount += 1;
		});
		const unsubscribeExperimental = onEvent("experimental", (event) => {
			if (event.featureId === "web-shield" && event.state === "detected") {
				sawWeb = true;
				if (activeFightCount >= 2) sawWebRearmed = true;
			}
			if (event.featureId === "acidic-spider" && event.state === "detected") sawAcid = true;
			if (event.featureId === "prayer-spike" && event.specialId === "prayer-mage") sawPrayer = true;
			if (event.featureId === "web-shield" && event.state === "disabled") sawWebDisabled = true;
		});
		const unsubscribeBudget = onEvent("experimentalbudget", (event) => {
			if (event.features.some((feature) => feature.everyNFrames > 4)) sawBudgetDecimation = true;
		});
		this.demoCleanup = () => {
			unsubscribeState();
			unsubscribeExperimental();
			unsubscribeBudget();
			settings.set("experimentalToggles", previousToggles);
			this.demoCleanup = null;
		};
		const finish = setTimeout(() => {
			emit({ type: "demoassertion", name: "web-shield fixture", passed: sawWeb, detail: sawWeb ? "template fixture verdict detected" : "no detected verdict" });
			emit({ type: "demoassertion", name: "acidic-spider fixture", passed: sawAcid, detail: sawAcid ? "color fixture verdict detected" : "no detected verdict" });
			emit({ type: "demoassertion", name: "prayer-spike fixture", passed: sawPrayer, detail: sawPrayer ? "mage projectile classified" : "no classified projectile" });
			emit({ type: "demoassertion", name: "confidence self-disable", passed: sawWebDisabled, detail: sawWebDisabled ? "low-confidence web detector suspended" : "detector did not suspend" });
			emit({ type: "demoassertion", name: "frame-budget decimation", passed: sawBudgetDecimation, detail: sawBudgetDecimation ? "cadence increased after budget breach" : "no cadence increase observed" });
			emit({ type: "demoassertion", name: "next-fight re-arm", passed: activeFightCount >= 2 && sawWebRearmed, detail: `${activeFightCount} active fight starts; ${sawWebRearmed ? "web detector fired again" : "no second-fight verdict"}` });
			this.demoCleanup?.();
		}, 6800);
		this.timers.push(finish);
	}

	stop(): void {
		this.demoCleanup?.();
		for (const timer of this.timers) {
			clearTimeout(timer);
		}
		this.timers = [];
	}
}

export function createDemoDriver(options: DemoDriverOptions = {}): DemoDriver {
	return new DemoDriver(options);
}
