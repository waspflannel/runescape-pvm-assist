# Alert audio

Alert clips are intentionally referenced by data-file id (`darkness`, `cocoon`,
`phase`, `threshold-50`, `threshold-25`, and `alert`). The current build uses a
short WebAudio fallback so browser demos and Alt1 sessions remain audible before
the owner records approved clips.

To add offline clips, export a short mono WAV for each id into this directory and
load it in `src/core/alerts/audio.ts` before the fallback tone. A typical offline
workflow is: generate speech in an offline TTS tool, trim it to under one second,
normalize it, and save 44.1 kHz mono WAV files named after the ids above.
