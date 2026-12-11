# Samples

This folder holds static sample reels shown on the dashboard "Try a sample first" card.

## Add a sample

1. Add the video, poster, and captions JSON files under `public/samples/`.
2. Add an entry to `public/samples/manifest.json` (and keep `lib/samples/manifest.ts` in sync).

### Manifest entry

```json
{
  "id": "sample-native",
  "mode": "transcribe",
  "languageCode": "te-IN",
  "title": "Native",
  "description": "Telugu script",
  "durationSec": 12,
  "video": "/samples/native.mp4",
  "poster": "/samples/native.jpg",
  "captions": "/samples/captions/native.json"
}
```

- `mode`: one of `transcribe` | `translit` | `codemix` | `translate`
- `languageCode`: app language code (for example `te-IN`, `en-IN`)
- `video` / `poster` / `captions`: paths under `/samples/`

## Video requirements

- 9:16 portrait, MP4 (H.264)
- 720x1280 recommended
- 30 seconds or less
- Under 6 MB
- Include audio if you want the reel to feel real (captions are pre-generated; no transcription runs)

Example ffmpeg command:

```bash
ffmpeg -i in.mp4 -vf "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280" -t 30 -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 96k -movflags +faststart out.mp4
```

## Poster requirements

- 360x640 JPG or WebP
- Under 80 KB
- Same frame/subject as the video

## Captions JSON schema

The captions file must match the app's existing result-cache shape:

```json
{
  "wordsPerLine": 1,
  "items": [
    { "text": "word", "start": 0.2, "end": 0.5 }
  ],
  "cues": [
    {
      "id": "sample-1",
      "start": 0.2,
      "end": 1.2,
      "text": "caption text",
      "words": [
        { "text": "caption", "start": 0.2, "end": 0.7 },
        { "text": "text", "start": 0.7, "end": 1.2 }
      ]
    }
  ]
}
```

- `items[]`: `TranscriptItem` (`text`, `start` seconds or `null`, `end` seconds or `null`)
- `cues[]`: `Cue` (`id`, `start`, `end`, `text`, optional `words[]` with `text/start/end`)
- `wordsPerLine`: `1 | 2 | 3`

These files are loaded locally by the app. Sample projects never call the transcription API.
