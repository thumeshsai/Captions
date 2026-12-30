# CaptionStudio

CaptionStudio is a web app for generating editable, timed captions/subtitles from short video or audio clips, then styling and exporting them.

## What it does

- Upload a short video/audio clip (up to 3 minutes / 200 MB)
- Generate captions with Sarvam speech-to-text (`saaras:v4`)
- Edit caption text and timing in the editor
- Style captions (templates, fonts, position, animation, active-word color)
- Export subtitles (`.srt`, `.vtt`, `.ass`) and video exports

## Caption modes

| UI label | Mode | Output |
| --- | --- | --- |
| Native script | `transcribe` | Native script |
| Mixed | `codemix` | Indic + English (Latin) mix |
| Roman script | `translit` | Romanized speech |
| English | `translate` | English translation |

Language can be auto-detected (`language_code=unknown`).

## How it works

1. Media is decoded locally in the browser (Web Audio API) and resampled to 16 kHz mono.
2. Audio is split into silence-aware chunks (max 28s).
3. Chunks are encoded as WAV (PCM s16le) and sent to the app API.
4. `POST /api/transcribe` forwards chunks to Sarvam (`https://api.sarvam.ai/speech-to-text`).
5. Transcript items are merged into timed cues for editing/export.

Raw media stays in the browser; only audio chunks needed for transcription are sent to the API.

## Auth & credits

- Sign-in is handled with Clerk.
- Each signed-in user gets **3 free caption generations**.
- A credit is used when a new caption generation starts (including regenerate / new language-style generation that requires processing).
- Editing, styling, previewing, and exporting existing captions do not use credits.

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

Required for core app:

- `SARVAM_API_KEY` (server-side only)
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`

Optional (persistent credits store; recommended for production/serverless):

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

If Upstash is not configured, credits/reservations fall back to in-memory behavior (not durable/shared across serverless instances).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm start` | Run production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Run tests (Vitest) |
| `npm run test:watch` | Tests in watch mode |

## Project notes

- Built with Next.js (App Router), React, TypeScript, and Clerk.
- Main app areas: landing, dashboard, editor, auth pages, and legal/content pages.
- Sample media/caption assets live under `public/samples/`.

## Limits

- Max media duration: **180 seconds (3 minutes)**
- Max file size: **200 MB**
- Max chunk duration: **28 seconds**
