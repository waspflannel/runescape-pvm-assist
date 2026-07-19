import * as a1lib from "alt1/base";
import { on as onEvent, type AlertEvent, type CaptureHealthEvent, type DemoAssertionEvent } from "./core/events";
import {
	getAlt1Api,
	subscribeEnvironment,
	type CheckStatus,
	type EnvironmentReport
} from "./core/env";
import { type CaptureLoop, type DetectorStatus } from "./core/capture";
import { settings, type ClosedPath, type SettingsStore } from "./core/settings";
import { type DemoDriver, type DemoEnvironmentMode } from "./demo";
import type { EncounterDefinition, BossId, Path } from "./encounters/types";
import type { FightState, ActiveFightState } from "./core/state/types";
import type { FightStateMachine } from "./core/state/machine";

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

function renderAlert(event: AlertEvent): void {
	addAlert(`${event.tier === "act" ? "ACT" : "INFO"} · ${event.windowText}`);
}

function renderDemoAssertion(event: DemoAssertionEvent): void {
	addAlert(`${event.passed ? "PASS" : "FAIL"} · ${event.name} · ${event.detail}`);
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

function formatDuration(seconds: number): string {
	const safeSeconds = Math.max(0, Math.floor(seconds));
	const minutes = Math.floor(safeSeconds / 60);
	return `${minutes}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function formatHp(hp: number): string {
	return hp.toLocaleString("en-US");
}

function displayPath(path: Path | null): string {
	return path ? path[0].toUpperCase() + path.slice(1) : "—";
}

function renderHud(state: FightState, encounter: EncounterDefinition): void {
	const name = getElement<HTMLElement>("hud-boss-name");
	const hp = getElement<HTMLElement>("hud-boss-hp");
	const hpPercent = getElement<HTMLElement>("hud-hp-percent");
	const hpFill = getElement<HTMLElement>("hud-hp-fill");
	const phase = getElement<HTMLElement>("hud-phase");
	const enrage = getElement<HTMLElement>("hud-enrage");
	const timer = getElement<HTMLElement>("hud-timer");
	const phaseSource = getElement<HTMLElement>("hud-phase-source");
	const bossTimer = getElement<HTMLElement>("hud-boss-timer");
	const splits = getElement<HTMLUListElement>("hud-splits");
	const path = getElement<HTMLElement>("hud-path");

	if (state.status === "idle") {
		name.textContent = state.lastKill ? "Waiting for next fight" : "Waiting for fight";
		hp.textContent = "—";
		hpPercent.textContent = "—";
		hpFill.style.width = "0%";
		phase.textContent = "P—";
		enrage.textContent = "—";
		timer.textContent = state.lastKill ? formatDuration(state.lastKill.durationSeconds) : "—";
		phaseSource.textContent = state.lastKill ? "Last kill recorded" : "Waiting for target";
		bossTimer.textContent = "Boss timer —";
		path.textContent = `Closed path ${displayPath(settings.get().closedPath)}`;
		renderSplits(splits, state.lastKill?.splits ?? []);
		return;
	}

	const active: ActiveFightState = state;
	const boss = encounter.bosses.find((identity) => identity.id === active.boss);
	const maxHp = boss?.maxHp ?? null;
	const percent = active.bossHp !== null && maxHp ? Math.max(0, Math.min(100, active.bossHp / maxHp * 100)) : null;
	name.textContent = boss?.name ?? "Unknown target";
	hp.textContent = active.bossHp === null ? "—" : formatHp(active.bossHp);
	hpPercent.textContent = percent === null ? "—" : `${percent.toFixed(1)}%`;
	hpFill.style.width = `${percent ?? 0}%`;
	phase.textContent = `${encounter.phases.find((definition) => definition.id === active.phase)?.displayName ?? `P${active.phase}`}${active.phaseSource === "estimated" ? " est." : ""}`;
	enrage.textContent = active.enrage === null ? "—" : `${active.enrage}%`;
	timer.textContent = formatDuration((Date.now() - active.startedAt) / 1000);
	phaseSource.textContent = active.phaseSource === "estimated" ? "Phase estimate" : "Phase from OCR";
	bossTimer.textContent = `Boss timer ${active.bossTimerSeconds === null ? "—" : formatDuration(active.bossTimerSeconds)}`;
	path.textContent = `Closed path ${displayPath(settings.get().closedPath)}`;
	renderSplits(splits, active.splits);
}

function renderSplits(list: HTMLUListElement, values: Array<{ phase: number; seconds: number }>): void {
	list.replaceChildren();
	if (values.length === 0) {
		const item = document.createElement("li");
		item.textContent = "—";
		list.append(item);
		return;
	}
	for (const split of values) {
		const item = document.createElement("li");
		item.textContent = `P${split.phase} ${formatDuration(split.seconds)}`;
		list.append(item);
	}
}

function renderOverlayPreview(text: string): void {
	if (a1lib.hasAlt1) {
		return;
	}
	const preview = getElement<HTMLElement>("overlay-preview");
	preview.hidden = false;
	preview.textContent = `Overlay preview · ${text}`;
	window.setTimeout(() => { preview.hidden = true; }, 1800);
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
	connectPhase1(machine: FightStateMachine, encounter: EncounterDefinition): void;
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
			const abandoned = getElement<HTMLButtonElement>("demo-abandoned");
			const mechanics = getElement<HTMLButtonElement>("demo-mechanics");
			if (!a1lib.hasAlt1) {
				controls.hidden = false;
			}
			mode.addEventListener("change", () => driver.setEnvironmentMode(mode.value as DemoEnvironmentMode));
			start.addEventListener("click", () => {
				driver.start();
				addAlert("Full-kill demo started: target, timer, phase, and threshold events are flowing through the event bus.");
			});
			abandoned.addEventListener("click", () => {
				driver.startAbandoned();
				addAlert("Abandoned demo started: target loss will reset the state machine.");
			});
			mechanics.addEventListener("click", () => {
				driver.startMechanicsKill();
				addAlert("Mechanics demo started: chat, debuff, cooldown, audio, and idle-suppression checks are running.");
			});
		},
		connectPhase1(machine: FightStateMachine, encounter: EncounterDefinition): void {
			let current = machine.getState();
			renderHud(current, encounter);
			onEvent("fightstate", (event) => {
				current = event.state;
				renderHud(current, encounter);
			});
			onEvent("overlaybanner", (event) => renderOverlayPreview(event.text));
			onEvent("alert", renderAlert);
			onEvent("demoassertion", renderDemoAssertion);
			store.subscribe(() => renderHud(current, encounter));
			window.setInterval(() => renderHud(current, encounter), 250);
		}
	};
}
