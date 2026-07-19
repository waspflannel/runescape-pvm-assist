import * as a1lib from "alt1/base";
import { on as onEvent, type CaptureHealthEvent } from "./core/events";
import {
	getAlt1Api,
	subscribeEnvironment,
	type CheckStatus,
	type EnvironmentReport
} from "./core/env";
import { type CaptureLoop, type DetectorStatus } from "./core/capture";
import { settings, type ClosedPath, type SettingsStore } from "./core/settings";
import { type DemoDriver, type DemoEnvironmentMode } from "./demo";

function getElement<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);
	if (!element) {
		throw new Error(`Missing UI element: #${id}`);
	}
	return element as T;
}

function statusLabel(status: CheckStatus): string {
	return status === "pass" ? "pass" : status === "fail" ? "fail" : status === "warn" ? "warn" : "unknown";
}

function addAlert(message: string): void {
	const list = getElement<HTMLUListElement>("alert-list");
	const empty = list.querySelector(".empty-state");
	empty?.remove();
	const item = document.createElement("li");
	item.textContent = message;
	list.prepend(item);
	while (list.children.length > 6) {
		list.lastElementChild?.remove();
	}
}

function renderEnvironment(report: EnvironmentReport): void {
	const list = getElement<HTMLUListElement>("environment-checks");
	const summary = getElement<HTMLSpanElement>("environment-summary");
	const dot = getElement<HTMLSpanElement>("env-status-dot");
	const text = getElement<HTMLSpanElement>("env-status-text");
	list.replaceChildren();

	for (const check of report.checks) {
		const item = document.createElement("li");
		item.className = "check-item";
		item.dataset.status = check.status;
		const checkDot = document.createElement("span");
		checkDot.className = `status-dot status-${statusLabel(check.status)}`;
		checkDot.setAttribute("aria-hidden", "true");
		const copy = document.createElement("div");
		copy.className = "check-copy-wrap";
		const line = document.createElement("div");
		line.className = "check-copy";
		const label = document.createElement("strong");
		label.textContent = check.label;
		const detail = document.createElement("span");
		detail.className = "check-detail";
		detail.textContent = check.detail;
		line.append(label, detail);
		copy.append(line);
		if (check.hint) {
			const hint = document.createElement("span");
			hint.className = "check-hint";
			hint.textContent = check.hint;
			copy.append(hint);
		}
		item.append(checkDot, copy);
		list.append(item);
	}

	summary.textContent = report.overall;
	dot.className = `status-dot status-${statusLabel(report.overall)}`;
	text.textContent = report.overall === "pass" ? "Environment ready" : `${report.overall} · setup check`;
}

function renderSettings(store: SettingsStore): void {
	const captureInterval = getElement<HTMLInputElement>("capture-interval");
	const volume = getElement<HTMLInputElement>("master-volume");
	const volumeValue = getElement<HTMLOutputElement>("volume-value");
	const alertsEnabled = getElement<HTMLInputElement>("alerts-enabled");
	const expertMode = getElement<HTMLInputElement>("expert-mode");
	const closedPath = getElement<HTMLSelectElement>("closed-path");
	const calibrationEnabled = getElement<HTMLInputElement>("calibration-enabled");

	store.subscribe((next) => {
		captureInterval.value = String(next.captureIntervalMs);
		volume.value = String(next.masterVolume);
		volumeValue.value = `${Math.round(next.masterVolume * 100)}%`;
		alertsEnabled.checked = next.alertsEnabled;
		expertMode.checked = next.expertMode;
		closedPath.value = next.closedPath ?? "";
		calibrationEnabled.checked = next.calibrationEnabled;
		getElement<HTMLElement>("calibration").hidden = !next.calibrationEnabled;
	});

	captureInterval.addEventListener("change", () => store.set("captureIntervalMs", Number(captureInterval.value)));
	volume.addEventListener("input", () => store.set("masterVolume", Number(volume.value)));
	alertsEnabled.addEventListener("change", () => store.set("alertsEnabled", alertsEnabled.checked));
	expertMode.addEventListener("change", () => store.set("expertMode", expertMode.checked));
	closedPath.addEventListener("change", () => store.set("closedPath", closedPath.value === "" ? null : closedPath.value as ClosedPath));
	calibrationEnabled.addEventListener("change", () => store.set("calibrationEnabled", calibrationEnabled.checked));
}

function bindOverlayTest(): void {
	const button = getElement<HTMLButtonElement>("overlay-test");
	const status = getElement<HTMLSpanElement>("overlay-test-status");
	const api = getAlt1Api();
	button.disabled = !a1lib.hasAlt1;
	if (api) {
		status.textContent = "Draws for 1.8 seconds";
	}

	button.addEventListener("click", () => {
		const currentApi = getAlt1Api();
		if (!currentApi) {
			status.textContent = "Alt1 is not available";
			addAlert("Overlay test is available only inside Alt1.");
			return;
		}
		if (!currentApi.permissionOverlay) {
			status.textContent = "Overlay permission required";
			addAlert("Overlay test blocked: enable overlay permission in Alt1.");
			return;
		}
		if (!currentApi.rsLinked) {
			status.textContent = "Link RuneScape first";
			addAlert("Overlay test blocked: link a RuneScape client first.");
			return;
		}
		const x = currentApi.rsX + 20;
		const y = currentApi.rsY + 20;
		currentApi.overLayRect(a1lib.mixColor(49, 196, 203), x, y, 170, 56, 1800, 2);
		currentApi.overLayTextEx("Overlay socket OK", a1lib.mixColor(255, 255, 255), 16, x + 85, y + 28, 1800, "", true, true);
		status.textContent = "Overlay drawn";
	});
}

function renderCaptureHealth(event: CaptureHealthEvent): void {
	getElement<HTMLSpanElement>("capture-health").textContent = `Capture: ${event.fps.toFixed(1)} fps · ${event.lastFrameMs} ms last frame`;
}

function renderDetectorStatuses(statuses: DetectorStatus[]): void {
	const target = getElement<HTMLSpanElement>("detector-health");
	if (statuses.length === 0) {
		target.textContent = "0 detectors";
		return;
	}
	const suspended = statuses.filter((status) => status.suspended).length;
	target.textContent = suspended > 0 ? `${suspended} detector${suspended === 1 ? "" : "s"} suspended` : `${statuses.length} detector${statuses.length === 1 ? "" : "s"} ready`;
}

export interface UiController {
	showBrowserMode(): void;
	connectCapture(loop: CaptureLoop): void;
	connectDemo(driver: DemoDriver): void;
}

export function bindUi(store: SettingsStore = settings): UiController {
	subscribeEnvironment(renderEnvironment);
	renderSettings(store);
	bindOverlayTest();
	onEvent("capturehealth", renderCaptureHealth);

	return {
		showBrowserMode(): void {
			const banner = getElement<HTMLElement>("mode-banner");
			banner.hidden = false;
			banner.textContent = "Browser mode — Alt1 features disabled, demo available.";
			getElement<HTMLElement>("demo-controls").hidden = false;
		},
		connectCapture(loop: CaptureLoop): void {
			loop.onStatus(renderDetectorStatuses);
		},
		connectDemo(driver: DemoDriver): void {
			const controls = getElement<HTMLElement>("demo-controls");
			const mode = getElement<HTMLSelectElement>("demo-environment");
			const start = getElement<HTMLButtonElement>("demo-start");
			if (!a1lib.hasAlt1) {
				controls.hidden = false;
			}
			mode.addEventListener("change", () => driver.setEnvironmentMode(mode.value as DemoEnvironmentMode));
			start.addEventListener("click", () => {
				driver.start();
				addAlert("Demo started: synthetic capture health is flowing through the event bus.");
			});
		}
	};
}
