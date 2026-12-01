# CaptionStudios

Generate editable, correctly timed subtitles from short video or audio clips. Built for Telugu and other Indian languages, with SRT/VTT export.

The raw media never leaves your browser. CaptionStudios extracts audio locally, splits it into short silence-aware chunks, and sends only small 16 kHz mono WAV chunks to the Sarvam AI speech-to-text API.

## Quick start

```bash
npm install
cp .env.example .env.local
# Add your Sarvam API key to .env.local
npm run dev
```

Open <http://localhost:3000>.

`SARVAM_API_KEY` is server-side only. It is read by `app/api/transcribe/route.ts` and never shipped to the browser.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm test` | Run Vitest once |
| `npm run test:watch` | Watch mode |

## How it works

1. **Local decode** — `lib/audio/decode.ts` decodes the file with Web Audio API and resamples to 16 kHz mono.
2. **Silence-aware chunking** — `lib/audio/chunking.ts` prefers quiet cut points and keeps chunks at most 28 seconds.
3. **WAV encoding** — `lib/audio/wav.ts` writes RIFF PCM s16le chunks, each under 1 MB.
4. **Orchestration** — `lib/transcribe/orchestrate.ts` runs up to 3 chunks concurrently, retries 429/5xx twice with exponential backoff, and merges progressive results in time order.
5. **Sarvam API** — `POST /api/transcribe` forwards one chunk to `https://api.sarvam.ai/speech-to-text` with `model=saaras:v4`.
6. **Cue building** — `lib/subtitles/cues.ts` breaks on pauses over 0.6 s and sentence punctuation, emits **one line per cue** (more, shorter cues), uses grapheme-aware line widths, ties karaoke word timings to each line, and enforces a 50 ms gap with no overlaps.
7. **Editing and export** — the timeline supports split, merge, delete, nudge, reorder, undo/redo, and SRT/VTT download.

### Output styles

| UI label | Mode | Granularity | Description |
| --- | --- | --- | --- |
| Native script | `transcribe` | word | Telugu/Devanagari/Tamil/Kannada/Malayalam script |
| Mixed | `codemix` | word | Indic words with English words in Latin script |
| Roman script | `translit` | word | Romanized speech, e.g. Tenglish |
| English | `translate` | segment | English translation |

Language `Auto-detect` sends `language_code=unknown`. Up to 50 key terms may be supplied; each is capped at 64 characters by the API route.

## Limits and privacy

- Max media duration: **180 seconds**
- Max file size: **200 MB**
- Max chunk duration: **28 seconds**
- Chunk format: **16 kHz mono PCM16 WAV, < 1 MB**
- Settings (language, style, key terms, preview) are stored in browser `localStorage` under `subtitlestudio.session.v1`.
- The timeline intentionally starts fresh on refresh: cues are never restored from a previous session.
- The in-memory transcription cache and per-IP rate limit are scoped to one server process. Restarting the server clears them.
- No raw video/audio file is uploaded; only individual WAV chunks are sent for transcription.

## Export

SRT and VTT files are named from the source clip, e.g. `wedding-reel.srt`. The **Add BOM** option prepends a UTF-8 BOM for editors that need it. **Copy transcript** joins cue text into a single plain-text paragraph.

## Design tokens and fonts

Colors are defined as CSS variables in `app/globals.css`: background `#0B0B12`, surfaces `#14141F` / `#1D1D2B`, border `#2A2A3C`, primary `#8B5CF6`, secondary `#EC4899`, highlight `#FACC15`, plus success, processing, warning and error tokens. Accents use `linear-gradient(135deg, #8B5CF6, #EC4899)`.

Headings use Plus Jakarta Sans, the UI uses Inter, timestamps use JetBrains Mono, and Indic scripts use Noto Sans Telugu/Devanagari/Tamil/Kannada/Malayalam. All fonts are loaded with `next/font/google` in `app/layout.tsx` as variable fonts with `display: swap`, so Next downloads and self-hosts them at build time — **no npm font packages are needed** and the browser makes no font requests to Google. A network connection is needed only when building the app.

The **Preview style → Caption font** selector switches the overlay between Noto Sans, Inter, Plus Jakarta Sans and JetBrains Mono. Latin typefaces always fall back to Noto Sans for Telugu and other Indic scripts so glyphs never disappear. The active cue and selected caption text use the highlight color.

## Karaoke captions

Cues carry optional word-level timings from Sarvam (`transcribe`, `codemix`, `translit`). The overlay renders each word as a span: the spoken word grows 6%, becomes semi-bold, and gets a white background with black text; the remaining words stay white, regular weight and unboxed. Transitions are 160 ms so the highlight glides between words. Translation cues and manually edited text get proportionally distributed timings as a fallback, so the effect works consistently for Telugu, Tenglish and English. Use **Preview style → Active word** to change the highlight color (default `#FFFFFF`); previously saved yellow highlights are migrated to white.

Word timings are authoritative: cue-boundary cleanup shrinks earlier cues instead of pushing later ones forward, and the active cue is chosen from word timings first. Overlapping ASR word starts are preserved rather than shifted, removing the lag between speech and highlight. Manual start-time edits move the cue's words with it.

## Reliability and hardening

- Route responses include `nosniff`, `strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and a restrictive `Permissions-Policy`.
- Sarvam requests time out after 45 seconds; timeouts are retryable through the normal backoff path.
- The transcription cache is bounded (50 entries, 30-minute TTL) and the rate-limit map prunes expired IPs.
- `app/error.tsx` provides a fallback UI with a retry action for unexpected render errors.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `SARVAM_API_KEY is not configured` | Add the key to `.env.local` and restart the dev server |
| 401/403 from Sarvam | Key is invalid or lacks access |
| 429 from Sarvam | Rate limit; orchestration retries automatically, but wait before retrying many clips |
| 502/5xx | Transient provider error; automatic retry handles up to two attempts |
| Empty captions | Clip may be silent; check that speech is audible in the extracted audio |
| Long clip rejected | Trim to 3 minutes or less |

## Project layout

```text
app/
  api/transcribe/route.ts   one-chunk API route
  page.tsx                  main studio UI
  globals.css               theme tokens and fonts
components/
  Dropzone.tsx              local file picker/dropzone
  VideoPreview.tsx          player + caption overlay
  CaptionOverlay.tsx        styled preview captions
  Timeline.tsx              editable cue list
lib/
  audio/                    decode, chunk, WAV encode
  sarvam/                   API client, normalizer, types
  transcribe/               pool, retry, cache, merge, orchestration
  subtitles/                cue builder and SRT/VTT export
  timeline/                 pure edit helpers
  media/                    validation and duration probing
```
