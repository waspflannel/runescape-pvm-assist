export interface CaptureHealthEvent {
	type: "capturehealth";
	fps: number;
	lastFrameMs: number;
}

export type DetectionEvent = CaptureHealthEvent;
export type DetectionEventType = DetectionEvent["type"];
type EventListener = (event: DetectionEvent) => void;

const listeners = new Set<EventListener>();

export function emit<E extends DetectionEvent>(event: E): void {
	for (const listener of [...listeners]) {
		try {
			listener(event);
		} catch {
			// A UI subscriber must not interrupt capture or the next subscriber.
		}
	}
}

export function on<K extends DetectionEventType>(
	type: K,
	listener: (event: Extract<DetectionEvent, { type: K }>) => void
): () => void {
	const wrapped: EventListener = (event) => {
		if (event.type === type) {
			listener(event as Extract<DetectionEvent, { type: K }>);
		}
	};
	listeners.add(wrapped);
	return () => listeners.delete(wrapped);
}
