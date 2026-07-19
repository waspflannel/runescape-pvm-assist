import * as a1lib from "alt1/base";

export type CheckStatus = "pass" | "fail" | "warn" | "unknown";

export interface EnvironmentSnapshot {
	hasAlt1: boolean;
	alt1Version: string | null;
	permissionPixel: boolean | null;
	permissionOverlay: boolean | null;
	rsLinked: boolean | null;
	rsScaling: number | null;
}

export interface EnvironmentCheck {
	id: string;
	label: string;
	status: CheckStatus;
	detail: string;
	hint?: string;
	affectsOverall?: boolean;
}

export interface EnvironmentReport {
	overall: CheckStatus;
	snapshot: EnvironmentSnapshot;
	checks: EnvironmentCheck[];
}

type EnvironmentListener = (report: EnvironmentReport) => void;
let override: Partial<EnvironmentSnapshot> | null = null;
let listenersRegistered = false;
const listeners = new Set<EnvironmentListener>();

export function getAlt1Api(): typeof alt1 | null {
	return a1lib.hasAlt1 && typeof alt1 !== "undefined" ? alt1 : null;
}

function readSnapshot(): EnvironmentSnapshot {
	const api = getAlt1Api();
	return {
		hasAlt1: a1lib.hasAlt1,
		alt1Version: api?.version ?? null,
		permissionPixel: api?.permissionPixel ?? null,
		permissionOverlay: api?.permissionOverlay ?? null,
		rsLinked: api?.rsLinked ?? null,
		rsScaling: api?.rsScaling ?? null
	};
}

export function getEnvironmentSnapshot(): EnvironmentSnapshot {
	return { ...readSnapshot(), ...(override ?? {}) };
}

function booleanCheck(
	id: string,
	label: string,
	value: boolean | null,
	passDetail: string,
	failDetail: string,
	hint?: string
): EnvironmentCheck {
	if (value === true) {
		return { id, label, status: "pass", detail: passDetail };
	}
	if (value === false) {
		return { id, label, status: "fail", detail: failDetail, hint };
	}
	return { id, label, status: "unknown", detail: "Unknown outside Alt1." };
}

export function buildEnvironmentReport(snapshot = getEnvironmentSnapshot()): EnvironmentReport {
	const checks: EnvironmentCheck[] = [
		{
			id: "alt1",
			label: "Alt1 present",
			status: snapshot.hasAlt1 ? "pass" : "fail",
			detail: snapshot.hasAlt1 ? "Alt1 API available." : "Alt1 not present."
		},
		{
			id: "version",
			label: "Alt1 version",
			status: snapshot.alt1Version ? "pass" : "unknown",
			detail: snapshot.alt1Version ?? "Unknown outside Alt1."
		},
		booleanCheck(
			"pixel",
			"Pixel permission",
			snapshot.permissionPixel,
			"Enabled.",
			"Not enabled.",
			"Enable in Alt1 → App permissions."
		),
		booleanCheck(
			"overlay",
			"Overlay permission",
			snapshot.permissionOverlay,
			"Enabled.",
			"Not enabled.",
			"Enable in Alt1 → App permissions."
		),
		booleanCheck(
			"rs-linked",
			"RuneScape client",
			snapshot.rsLinked,
			"Client linked.",
			"Client not linked."
		),
		{
			id: "scaling",
			label: "RuneScape scaling",
			status: snapshot.rsScaling === null || snapshot.rsLinked !== true
				? "unknown"
				: snapshot.rsScaling === 1 ? "pass" : "warn",
			detail: snapshot.rsScaling === null || snapshot.rsLinked !== true
				? "Unknown until the client is linked."
				: `${snapshot.rsScaling.toFixed(2)}× UI scale`,
			hint: snapshot.rsScaling !== null && snapshot.rsLinked === true && snapshot.rsScaling !== 1
				? "Set Graphics → Game and UI Scale to 100%."
				: undefined
		},
		{
			id: "buff-bar",
			label: "Buff-bar size",
			status: "unknown",
			detail: "Confirm the small buff bar in game.",
			hint: "This requirement cannot be detected here.",
			affectsOverall: false
		}
	];

	const readinessChecks = checks.filter((check) => check.affectsOverall !== false);
	const overall: CheckStatus = readinessChecks.some((check) => check.status === "fail")
		? "fail"
		: readinessChecks.some((check) => check.status === "warn")
			? "warn"
			: readinessChecks.some((check) => check.status === "unknown") ? "unknown" : "pass";

	return { overall, snapshot, checks };
}

export function subscribeEnvironment(listener: EnvironmentListener): () => void {
	listeners.add(listener);
	listener(buildEnvironmentReport());
	return () => listeners.delete(listener);
}

export function refreshEnvironment(): EnvironmentReport {
	const report = buildEnvironmentReport();
	for (const listener of [...listeners]) {
		listener(report);
	}
	return report;
}

export function setEnvironmentOverride(next: Partial<EnvironmentSnapshot> | null): void {
	override = next ? { ...next } : null;
	refreshEnvironment();
}

export function initializeEnvironmentEvents(): void {
	if (listenersRegistered) {
		return;
	}
	listenersRegistered = true;
	if (!a1lib.hasAlt1) {
		return;
	}
	for (const eventName of ["permissionchanged", "rslinked", "rsunlinked"] as const) {
		a1lib.on(eventName, refreshEnvironment);
	}
}
