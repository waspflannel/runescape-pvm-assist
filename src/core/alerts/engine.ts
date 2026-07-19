import { banner, overlayColors } from "../overlay";
import { emit, on as onEvent, type AlertEvent, type ChatMatchEvent, type DebuffEvent } from "../events";
import { settings } from "../settings";
import type { EncounterDefinition, AlertDefinition } from "../../encounters/types";
import type { FightState, ActiveFightState } from "../state/types";
import { alertAudio } from "./audio";

export interface AlertEngineOptions {
	clock?: () => number;
}

export class AlertEngine {
	private readonly clock: () => number;
	private state: FightState = { status: "idle", lastKill: null };
	private readonly cooldowns = new Map<string, number>();
	private unsubscribers: Array<() => void> = [];

	constructor(private readonly encounter: EncounterDefinition, options: AlertEngineOptions = {}) {
		this.clock = options.clock ?? (() => Date.now());
	}

	connect(): void {
		if (this.unsubscribers.length > 0) {
			return;
		}
		this.unsubscribers = [
			onEvent("fightstate", (event) => this.consumeState(event.state)),
			onEvent("chatmatch", (event) => this.consumeChat(event)),
			onEvent("debuff", (event) => this.consumeDebuff(event))
		];
	}

	disconnect(): void {
		for (const unsubscribe of this.unsubscribers) {
			unsubscribe();
		}
		this.unsubscribers = [];
	}

	test(alertId: string): boolean {
		const definition = this.encounter.alerts.find((alert) => alert.id === alertId);
		return definition ? this.dispatch(definition, this.clock(), true) : false;
	}

	private consumeState(next: FightState): void {
		const previous = this.state;
		this.state = next;
		if (previous.status !== "active" || next.status !== "active") {
			if (previous.status !== "active" && next.status === "active") {
				this.cooldowns.clear();
			}
			return;
		}
		if (next.phase !== previous.phase) {
			this.dispatchStateAlerts("phase-change", next, this.clock());
		}
		for (const alert of this.encounter.alerts) {
			if (alert.trigger.type !== "state" || alert.trigger.condition !== "threshold") {
				continue;
			}
			if (alert.trigger.boss !== next.boss || alert.trigger.thresholdHp === undefined || previous.boss !== next.boss) {
				continue;
			}
			if (previous.bossHp !== null && next.bossHp !== null && previous.bossHp > alert.trigger.thresholdHp && next.bossHp <= alert.trigger.thresholdHp) {
				this.dispatch(alert, this.clock());
			}
		}
	}

	private consumeChat(event: ChatMatchEvent): void {
		if (this.state.status !== "active") {
			return;
		}
		for (const alert of this.encounter.alerts) {
			if (alert.trigger.type === "chatmatch" && alert.trigger.patternId === event.patternId) {
				this.dispatch(alert, this.clock());
			}
		}
	}

	private consumeDebuff(event: DebuffEvent): void {
		if (this.state.status !== "active") {
			return;
		}
		for (const alert of this.encounter.alerts) {
			if (alert.trigger.type !== "debuff" || alert.trigger.debuffId !== event.id) {
				continue;
			}
			if (alert.trigger.active === undefined || alert.trigger.active === event.active) {
				this.dispatch(alert, this.clock());
			}
		}
	}

	private dispatchStateAlerts(condition: "phase-change", state: ActiveFightState, at: number): void {
		for (const alert of this.encounter.alerts) {
			if (alert.trigger.type === "state" && alert.trigger.condition === condition) {
				this.dispatch(alert, at, false, state);
			}
		}
	}

	private dispatch(definition: AlertDefinition, at: number, allowIdle = false, state = this.state): boolean {
		if (!allowIdle && state.status !== "active") {
			return false;
		}
		const currentSettings = settings.get();
		if (!currentSettings.alertsEnabled || currentSettings.alertToggles[definition.id] === false || currentSettings.expertMode && definition.tier === "info") {
			return false;
		}
		const last = this.cooldowns.get(definition.id);
		if (last !== undefined && at - last < definition.cooldownMs) {
			return false;
		}
		this.cooldowns.set(definition.id, at);
		const phase = state.status === "active" ? String(state.phase) : "—";
		const windowText = definition.windowText.replace(/\{phase\}/g, phase);
		const overlayText = definition.overlayText.replace(/\{phase\}/g, phase);
		const event: AlertEvent = {
			type: "alert",
			alertId: definition.id,
			tier: definition.tier,
			windowText,
			overlayText,
			audioClip: definition.audioClip,
			occurredAt: at
		};
		emit(event);
		if (definition.tier === "act") {
			banner(overlayText, overlayColors.danger, 2400);
			alertAudio.play(definition.audioClip);
		}
		return true;
	}
}
