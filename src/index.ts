import "./style.css";
import * as a1lib from "alt1/base";
import { CaptureLoop } from "./core/capture";
import { getEnvironmentSnapshot, initializeEnvironmentEvents } from "./core/env";
import { settings } from "./core/settings";
import { createDemoDriver } from "./demo";
import { bindUi } from "./ui";

function boot(): void {
	// Boot order is deliberate: settings → environment → UI → capture → demo.
	initializeEnvironmentEvents();
	const ui = bindUi(settings);

	if (a1lib.hasAlt1) {
		a1lib.identifyApp("./appconfig.json");
		const capture = new CaptureLoop({
			getEnvironment: getEnvironmentSnapshot,
			getSettings: settings.get.bind(settings)
		});
		ui.connectCapture(capture);
		capture.start();
	} else {
		ui.showBrowserMode();
	}

	const demo = createDemoDriver();
	ui.connectDemo(demo);
	if (new URLSearchParams(window.location.search).get("demo") === "1") {
		demo.start();
	}
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
	boot();
}
