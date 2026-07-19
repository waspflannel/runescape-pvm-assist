import "./style.css";
import * as a1lib from "alt1/base";
import { CaptureLoop } from "./core/capture";
import { getEnvironmentSnapshot, initializeEnvironmentEvents } from "./core/env";
import { emit, on as onEvent } from "./core/events";
import { CalibrationController } from "./core/calibration";
import { TargetDetector } from "./core/detectors/target";
import { BossTimerDetector } from "./core/detectors/bosstimer";
import { EnrageDetector } from "./core/detectors/enrage";
import { ChatDetector } from "./core/detectors/chat";
import { DebuffDetector } from "./core/detectors/buffs";
import { FightStateMachine } from "./core/state/machine";
import { Forecaster } from "./core/state/forecaster";
import { ExperimentalFramework } from "./core/experimental";
import { createExperimentalFeatures } from "./core/experimental-detectors";
import { ExperimentalCaptureDetector } from "./core/experimental-capture";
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
	const experimental = new ExperimentalFramework({
		budgetMs: 2,
		isEnabled: (featureId) => settings.get().experimentalToggles[featureId] === true
	});
	for (const feature of createExperimentalFeatures()) {
		experimental.register(feature);
	}
	const capture = new CaptureLoop({
		getEnvironment: getEnvironmentSnapshot,
		getSettings: settings.get.bind(settings)
	});
	capture.register(targetDetector);
	capture.register(bossTimerDetector);
	capture.register(enrageDetector);
	capture.register(chatDetector);
	capture.register(debuffDetector);
	capture.register(new ExperimentalCaptureDetector(experimental));
	const calibration = new CalibrationController(targetDetector, bossTimerDetector, enrageDetector, capture, debuffDetector);
	calibration.bind();
	const alertEngine = new AlertEngine(araxxorEncounter, { clock: () => demoDriven ? demoClock : Date.now() });
	alertEngine.connect();
	const forecaster = new Forecaster(araxxorEncounter);
	const forecastClock = () => demoDriven ? demoClock : Date.now();
	let experimentalFightActive = false;
	onEvent("fightstate", (event) => {
		const active = event.state.status === "active";
		if (active && !experimentalFightActive) {
			experimental.startFight();
		}
		if (!active && experimentalFightActive) {
			experimental.endFight();
		}
		experimentalFightActive = active;
	});
	onEvent("experimentalfixture", (event) => {
		for (const detection of experimental.runFrame(event.frame, event.at)) {
			emit(detection);
		}
	});
	const publishForecast = (forecast: ReturnType<Forecaster["consume"]>): void => {
		if (forecast) {
			emit(forecast);
		}
	};
	onEvent("fightstate", (event) => publishForecast(forecaster.consume(event, event.state, forecastClock())));
	onEvent("capturehealth", () => publishForecast(forecaster.tick(machine.getState(), forecastClock())));
	onEvent("specialobserved", (event) => publishForecast(forecaster.consume(event, machine.getState(), event.at)));
	onEvent("resync", (event) => publishForecast(forecaster.consume(event, machine.getState(), event.at)));
	onEvent("chatmatch", (event) => {
		if (event.specialId) {
			emit({ type: "specialobserved", specialId: event.specialId, source: "detected", at: forecastClock() });
		}
	});
	onEvent("debuff", (event) => {
		if (event.active && event.id === "cocoon-stun") {
			emit({ type: "specialobserved", specialId: "cocoon", source: "detected", at: forecastClock() });
		}
	});
	settings.subscribe((next) => publishForecast(forecaster.setForm(next.form, machine.getState(), forecastClock())));
	if (a1lib.hasAlt1) {
		a1lib.on("alt1pressed", () => {
			const at = forecastClock();
			if (machine.getState().status === "active") {
				emit({ type: "resync", at });
			} else {
				emit({ type: "detectorstatus", detector: "forecaster", status: "resync-ignored", detail: "Alt+1 outside a fight" });
			}
		});
	}
	machine.connect();
	ui.connectPhase1(machine, araxxorEncounter);
	ui.connectForecaster(forecaster);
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
	} else if (demoQuery === "forecast") {
		demo.startForecastKill();
	} else if (demoQuery === "experimental") {
		demo.startExperimental();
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
