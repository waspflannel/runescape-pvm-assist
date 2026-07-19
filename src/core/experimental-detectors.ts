import type { ExperimentalFeature, ExperimentalFixtureFrame, ExperimentalFrame, ExperimentalResult } from "./experimental";

function isFixture(frame: ExperimentalFrame): frame is ExperimentalFixtureFrame {
	return typeof frame === "object" && frame !== null && "kind" in frame && frame.kind === "experimental-fixture";
}

function clamp(value: number): number {
	return Math.max(0, Math.min(1, value));
}

function imageAcidQuality(image: ImageData): number {
	let green = 0;
	const stride = Math.max(1, Math.floor(Math.max(image.width, image.height) / 120));
	let sampled = 0;
	for (let y = 0; y < image.height; y += stride) {
		for (let x = 0; x < image.width; x += stride) {
			const offset = (y * image.width + x) * 4;
			const r = image.data[offset] ?? 0;
			const g = image.data[offset + 1] ?? 0;
			const b = image.data[offset + 2] ?? 0;
			sampled += 1;
			if (g > 120 && g > r * 1.35 && g > b * 1.2) green += 1;
		}
	}
	return sampled === 0 ? 0 : clamp(green / sampled / 0.02);
}

export function createExperimentalFeatures(): ExperimentalFeature[] {
	return [
		{
			id: "web-shield",
			label: "Web-shield template",
			everyNFrames: 4,
			qualityThreshold: 0.65,
			windowSize: 3,
				detector: (frame): ExperimentalResult => {
				if (isFixture(frame)) {
					const quality = frame.webShieldQuality ?? 0;
					return { state: frame.webShieldPresent ? "detected" : "cleared", quality, detail: frame.webShieldPresent ? "Fixture cobweb template matched." : "Fixture shield absent.", specialId: "web-shield", costMs: frame.costMs };
				}
				return { state: "cleared", quality: 0, detail: "No owner cobweb template fixture configured." };
			}
		},
		{
			id: "acidic-spider",
			label: "Acidic-spider color scan",
			everyNFrames: 3,
			qualityThreshold: 0.55,
			windowSize: 3,
			detector: (frame): ExperimentalResult => {
				if (isFixture(frame)) {
					const quality = frame.acidSpiderQuality ?? 0;
					return { state: frame.acidSpiderPresent ? "detected" : "cleared", quality, detail: frame.acidSpiderPresent ? "Fixture acid-green blob is stable." : "Fixture spider absent.", specialId: "acidic-spider", costMs: frame.costMs };
				}
				const quality = imageAcidQuality(frame);
				return { state: quality >= 0.55 ? "detected" : "cleared", quality, detail: "Downscaled acid-green color signature; camera/path confounds remain unverified.", specialId: "acidic-spider" };
			}
		},
		{
			id: "acid-readout",
			label: "Acid percentage OCR",
			everyNFrames: 4,
			qualityThreshold: 0.8,
			windowSize: 3,
			detector: (frame): ExperimentalResult => {
				if (isFixture(frame) && frame.acidPercent !== undefined) {
					return { state: "detected", quality: 1, detail: `Fixture acid readout ${frame.acidPercent}%.` };
				}
				return { state: "cleared", quality: 0, detail: "Acid display region is not configured from an owner capture." };
			}
		},
		{
			id: "prayer-spike",
			label: "P4 prayer projectile spike",
			everyNFrames: 5,
			qualityThreshold: 0.9,
			windowSize: 3,
			detector: (frame): ExperimentalResult => {
				if (isFixture(frame) && frame.prayerKind && frame.prayerKind !== "unknown") {
					return { state: "detected", quality: frame.prayerQuality ?? 0, detail: `Fixture projectile classified as ${frame.prayerKind}.`, specialId: `prayer-${frame.prayerKind}` };
				}
				return { state: "cleared", quality: 0, detail: "Prayer projectile fixture is not sufficient for a safe call." };
			}
		}
	];
}
