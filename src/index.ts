import "./style.css";
import * as a1lib from "alt1/base";
import { CaptureLoop } from "./core/capture";
import { getEnvironmentSnapshot, initializeEnvironmentEvents } from "./core/env";
import { CalibrationController } from "./core/calibration";
import { TargetDetector } from "./core/detectors/target";
import { BossTimerDetector } from "./core/detectors/bosstimer";
import { EnrageDetector } from "./core/detectors/enrage";
import { ChatDetector } from "./core/detectors/chat";
import { DebuffDetector } from "./core/detectors/buffs";
import { FightStateMachine } from "./core/state/machine";
import { AlertEngine } from "./core/alerts/engine";
import { araxxorEncounter } from "./encounters/araxxor";
import { settings } from "./core/settings";
import { createDemoDriver } from "./demo";
import { bindUi } from "./ui";

function boot(): void {
	// Boot order is deliberate: settings → environment → UI → capture → demo.
	initializeEnvironmentEvents();
	const ui = bindUi(settings);
	const demoQuery = new URLSearchParams(window.location.search).get("demo");
	let demoBase = Date.now();
	let demoClock = demoBase;
	const demoDriven = !a1lib.hasAlt1;
	const machine = new FightStateMachine(araxxorEncounter, {
		clock: () => demoDriven ? demoClock : Date.now(),
		abandonAfterMs: demoDriven && demoQuery === "abandoned" ? 3000 : undefined
	});
	const targetDetector = new TargetDetector();
	const bossTimerDetector = new BossTimerDetector();
	const enrageDetector = new EnrageDetector();
	const chatDetector = new ChatDetector(araxxorEncounter);
	const debuffDetector = new DebuffDetector();
	const capture = new CaptureLoop({
		getEnvironment: getEnvironmentSnapshot,
		getSettings: settings.get.bind(settings)
	});
	capture.register(targetDetector);
	capture.register(bossTimerDetector);
	capture.register(enrageDetector);
	capture.register(chatDetector);
	capture.register(debuffDetector);
	const calibration = new CalibrationController(targetDetector, bossTimerDetector, enrageDetector, capture, debuffDetector);
	calibration.bind();
	const alertEngine = new AlertEngine(araxxorEncounter, { clock: () => demoDriven ? demoClock : Date.now() });
	alertEngine.connect();
	machine.connect();
	ui.connectPhase1(machine, araxxorEncounter);
	ui.connectCapture(capture);

	if (a1lib.hasAlt1) {
		a1lib.identifyApp("./appconfig.json");
		capture.start();
	} else {
		ui.showBrowserMode();
	}

	const demo = createDemoDriver({
		setTime: (atMs) => {
			if (atMs === 0) {
				demoBase = Date.now();
			}
			demoClock = demoBase + atMs;
		}
	});
	ui.connectDemo(demo);
	if (demoQuery === "1") {
		demo.startFullKill();
	} else if (demoQuery === "mechanics") {
		demo.startMechanicsKill();
	} else if (demoQuery === "health") {
		demo.startHealth();
	} else if (demoQuery === "abandoned") {
		demo.startAbandoned();
	}
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
	boot();
}
