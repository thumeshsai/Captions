/** Target sample rate for Sarvam transcription chunks. */
export const TARGET_SAMPLE_RATE = 16_000;

/** Maximum duration for a single transcription request/chunk. */
export const MAX_CHUNK_SECONDS = 28;

/** Minimum chunk duration to avoid tiny tail chunks. */
export const MIN_CHUNK_SECONDS = 10;

/** Look for a quiet cut point in the final seconds of the max window. */
export const SILENCE_SEARCH_SECONDS = 3;

/** RMS frame size used when searching for a quiet cut point. */
export const SILENCE_FRAME_MS = 50;

/** 16-bit mono PCM WAV at 16 kHz: 28s is ~896 KB, safely under 1 MB. */
export const MAX_WAV_BYTES = 1_000_000;

/** Maximum media duration accepted by the app. */
export const MAX_MEDIA_SECONDS = 180;

/** A sane upload size guard before decoding. */
export const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
