import { MAX_MEDIA_SECONDS, TARGET_SAMPLE_RATE } from "./constants";
import type { DecodedAudio } from "./types";

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const withWebkit = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? withWebkit.webkitAudioContext ?? null;
}

function getOfflineAudioContextCtor(): typeof OfflineAudioContext | null {
  if (typeof window === "undefined") return null;
  const withWebkit = window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext };
  return window.OfflineAudioContext ?? withWebkit.webkitOfflineAudioContext ?? null;
}

/**
 * Decode a media file in the browser and resample it to 16 kHz mono PCM.
 * The raw file stays local; only the returned samples are used for chunking.
 */
export async function decodeAndResampleToMono16k(file: Blob): Promise<DecodedAudio> {
  const AudioContextCtor = getAudioContextCtor();
  const OfflineAudioContextCtor = getOfflineAudioContextCtor();

  if (!AudioContextCtor || !OfflineAudioContextCtor) {
    throw new Error("Your browser doesn't support audio decoding. Try a recent Chrome or Edge.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const audioContext = new AudioContextCtor();

  let decoded: AudioBuffer;
  try {
    // decodeAudioData may detach the buffer in some implementations; pass a copy.
    decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error(
      "We couldn't decode that file's audio track. Try MP4 (H.264/AAC) or a standard MP3/WAV file.",
    );
  } finally {
    void audioContext.close().catch(() => undefined);
  }

  if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) {
    throw new Error("This file has no readable audio track. Try another clip.");
  }

  if (decoded.duration > MAX_MEDIA_SECONDS) {
    throw new Error("That clip is longer than 3 minutes. Trim it and try again.");
  }

  const frameCount = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
  const offline = new OfflineAudioContextCtor(1, frameCount, TARGET_SAMPLE_RATE);
  const source = offline.createBufferSource();

  // Mix all channels down by rendering into a mono offline context.
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);

  let rendered: AudioBuffer;
  try {
    rendered = await offline.startRendering();
  } catch {
    throw new Error("We couldn't process that audio on this device. Try a shorter clip.");
  }

  const samples = rendered.getChannelData(0).slice();
  const durationSec = samples.length / TARGET_SAMPLE_RATE;

  return {
    samples,
    sampleRate: TARGET_SAMPLE_RATE,
    durationSec,
  };
}
