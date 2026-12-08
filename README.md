# CaptionStudios

Generate editable, correctly timed subtitles from short video or audio clips. Built for Telugu and other Indian languages, with SRT/VTT/ASS export.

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

## Layout

CaptionStudios uses a three-pane editor shell (`components/EditorShell.tsx`):

- **Top bar**: brand, autosave status, New clip, Download .SRT/.VTT, primary Export (video).
- **Left panel**: caption list (timestamp + editable text), output-script badge, language/output style/key terms, generate/progress/retry, privacy note.
- **Center stage**: 9:16 phone-style preview (`container-type: inline-size`) with video/audio, caption overlay, and floating playback controls.
- **Right panel**: caption template cards (live previews), font/size/position/animation/active-word color controls, export actions.
- **Bottom timeline**: toolbar (Add text/Split/Merge/Delete/Undo/Redo/zoom/shortcuts), time ruler, cue blocks, waveform strip, playhead.

Responsive behavior: under 900px the editor stacks as top bar, stage, templates, captions list, then timeline.

## Design tokens and fonts

- **Theme**: warm near-black dark UI (`#0c0b0a` background, `#16130f` panels, `#26211a` borders) with a single warm amber accent (`#f4a623`) for primary actions, active cues, waveform, selected templates, and badges.
- **UI type**: Inter (UI/headings) + JetBrains Mono (timecodes/technical labels).
- **Caption fonts**: Latin display/UI fonts (Inter, Plus Jakarta Sans, Montserrat, Poppins, Bebas Neue, JetBrains Mono) paired with Telugu-capable fonts so Indic scripts render correctly: Noto Sans Telugu/Devanagari/Tamil/Kannada/Malayalam, plus Anek Telugu, Ramabhadra, Mandali, Hind Guntur.
- **Caption rendering**: container-query (`cqw`) sizing relative to the preview box, `letter-spacing: 0`, and Indic-safe line height for Telugu/Indic conjuncts.

## How it works

1. **Local decode** — `lib/audio/decode.ts` decodes the file with Web Audio API and resamples to 16 kHz mono.
2. **Silence-aware chunking** — `lib/audio/chunking.ts` prefers quiet cut points and keeps chunks at most 28 seconds.
3. **WAV encoding** — `lib/audio/wav.ts` writes RIFF PCM s16le chunks, each under 1 MB.
4. **Orchestration** — `lib/transcribe/orchestrate.ts` runs up to 3 chunks concurrently, retries 429/5xx twice with exponential backoff, and merges progressive results in time order.
5. **Sarvam API** — `POST /api/transcribe` forwards one chunk to `https://api.sarvam.ai/speech-to-text` with `model=saaras:v3`.
6. **Cue building** — `lib/subtitles/cues.ts` builds timed cues from transcript items and enforces no-overlap timing constraints.
7. **Editing and export** — timeline/editor supports split, merge, delete, nudge, reorder, undo/redo, and SRT/VTT/ASS/video export.

### Output styles

| UI label | Mode | Description |
| --- | --- | --- |
| Native script | `transcribe` | Native script output |
| Mixed | `codemix` | Indic words with English words in Latin script |
| Roman script | `translit` | Romanized speech |
| English | `translate` | English translation |

Language `Auto-detect` sends `language_code=unknown`.

## Limits and privacy

- Max media duration: **180 seconds**
- Max file size: **200 MB**
- Max chunk duration: **28 seconds**
- Chunk format: **16 kHz mono PCM16 WAV, < 1 MB**
- Settings, captions, and transcript session state are stored in browser `localStorage` under `captionstudios.session.v1` (media file is stored locally in IndexedDB for restore).
- Only short audio chunks are sent to Sarvam for transcription.

## Project layout

```
app/
  page.tsx                 Editor state + handlers + shell wiring
  layout.tsx               Fonts and metadata
  globals.css              Design tokens
  api/transcribe/route.ts  Sarvam proxy (server-only key)
components/
  EditorShell.*            Three-pane editor layout
  Dropzone.*               Local file picker/validation
  VideoPreview.*           Media preview + floating controls
  CaptionOverlay.*         Caption rendering/preview
  TemplateCard.*           Template preview cards
  Timeline.*               Timeline track/ruler/waveform/editor
lib/
  audio/                   Decode, chunk, WAV encode, prepare
  sarvam/                  Sarvam client, validation, types
  transcribe/              Orchestration, cache, merge
  subtitles/               Cue building/export helpers
  timeline/                Timeline edit helpers/types/waveform
```

## Notes

- Caption overlay styles are rendered live in the preview and applied during video export.
- SRT/VTT carry text/timing; ASS/video export carry richer styling.
- Waveform peaks are downsampled from decoded audio for rendering (no second decode).
