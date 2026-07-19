import { settings } from "../settings";

const tones: Record<string, number> = {
	darkness: 440,
	cocoon: 660,
	phase: 520,
	"threshold-50": 350,
	"threshold-25": 260,
	alert: 740
};

/**
 * Audio is deliberately self-contained. When an offline clip is added under
 * src/audio, the same clip id can be loaded by a future adapter; until then a
 * short WebAudio cue keeps the browser demo and Alt1 fallback audible.
 */
export class AlertAudio {
	private context: AudioContext | null = null;

	play(clip: string): void {
		if (settings.get().masterVolume <= 0 || typeof window === "undefined") {
			return;
		}
		try {
			const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!AudioContextCtor) {
				return;
			}
			this.context ??= new AudioContextCtor();
			void this.context.resume();
			const oscillator = this.context.createOscillator();
			const gain = this.context.createGain();
			const start = this.context.currentTime;
			const frequency = tones[clip] ?? tones.alert;
			oscillator.type = "sine";
			oscillator.frequency.setValueAtTime(frequency, start);
			oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.18, start + 0.09);
			gain.gain.setValueAtTime(0.0001, start);
			gain.gain.exponentialRampToValueAtTime(Math.max(0.02, settings.get().masterVolume * 0.18), start + 0.012);
			gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
			oscillator.connect(gain).connect(this.context.destination);
			oscillator.start(start);
			oscillator.stop(start + 0.2);
		} catch {
			// Audio is advisory; a locked or unavailable context must not affect alerts.
		}
	}
}

export const alertAudio = new AlertAudio();
