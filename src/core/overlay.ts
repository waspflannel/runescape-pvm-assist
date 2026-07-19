import * as a1lib from "alt1/base";
import { emit } from "./events";
import { getAlt1Api } from "./env";

export const overlayColors = {
	phase: a1lib.mixColor(49, 196, 203),
	warning: a1lib.mixColor(242, 173, 69),
	danger: a1lib.mixColor(239, 107, 115)
};

export function banner(text: string, color: number, durationMs: number): void {
	emit({ type: "overlaybanner", text, color, durationMs });
	const api = getAlt1Api();
	if (!api || !api.permissionOverlay || !api.rsLinked) {
		return;
	}
	try {
		const x = api.rsX + Math.floor(api.rsWidth / 2);
		const y = api.rsY + Math.floor(api.rsHeight * 0.28);
		api.overLaySetGroup("phase1-banners");
		api.overLayTextEx(text, color, 22, x, y, durationMs, "", true, true);
	} catch {
		// A banner is advisory; overlay errors must never interrupt capture.
	}
}
