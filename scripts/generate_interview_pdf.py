from fpdf import FPDF
from datetime import datetime

class PDF(FPDF):
    def header(self):
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(100, 100, 100)
        self.cell(0, 8, "CaptionStudios - Interview Project Guide", align="R")
        self.ln(10)

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(120, 120, 120)
        self.cell(0, 10, f"Page {self.page_no()}/{{nb}}", align="C")

    def section_title(self, title):
        self.set_font("Helvetica", "B", 14)
        self.set_text_color(0, 113, 227)
        self.cell(0, 10, title, ln=1)
        self.set_draw_color(0, 113, 227)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(4)

    def subsection(self, title):
        self.set_font("Helvetica", "B", 11)
        self.set_text_color(29, 29, 31)
        self.cell(0, 8, title, ln=1)
        self.ln(1)

    def body(self, text):
        self.set_font("Helvetica", "", 10.5)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 6, text)
        self.ln(2)

    def bullet(self, text):
        self.set_font("Helvetica", "", 10.5)
        self.set_text_color(40, 40, 40)
        x = self.get_x()
        self.cell(6, 6, "-", ln=0)
        self.multi_cell(0, 6, text)
        self.ln(1)


pdf = PDF()
pdf.alias_nb_pages()
pdf.set_auto_page_break(auto=True, margin=18)
pdf.add_page()

# Title
pdf.set_font("Helvetica", "B", 24)
pdf.set_text_color(29, 29, 31)
pdf.cell(0, 14, "CaptionStudios", ln=1, align="C")
pdf.set_font("Helvetica", "", 13)
pdf.set_text_color(80, 80, 80)
pdf.cell(0, 8, "Interview Project Explanation Guide", ln=1, align="C")
pdf.set_font("Helvetica", "", 10)
pdf.set_text_color(120, 120, 120)
pdf.cell(0, 7, f"Generated: {datetime.now().strftime('%B %d, %Y')}", ln=1, align="C")
pdf.ln(6)

# 1. Simple project summary
pdf.section_title("1. Simple Project Summary (30-second answer)")
pdf.body(
    "CaptionStudios is a web app that takes a short video or audio clip and automatically generates "
    "editable, word-timed subtitles. It is designed for Indian-language reels and short videos, supporting "
    "languages like Telugu, Hindi, Tamil, Kannada, Malayalam, and English. The user can upload a clip, "
    "generate captions, edit them, preview them on the video, and export them as SRT, VTT, or ASS files."
)
pdf.body(
    "The key idea is privacy and speed: the raw video never leaves the user's browser. Only small audio "
    "chunks are sent to the speech-to-text API for transcription."
)

# 2. Problem
pdf.section_title("2. Problem It Solves")
pdf.bullet("Creating subtitles manually is slow and tedious, especially for short-form content.")
pdf.bullet("Many creators need subtitles for reels/shorts in Indian languages, not just English.")
pdf.bullet("Users want subtitles that are timed accurately to words, not just rough sentence blocks.")
pdf.bullet("Creators need editable subtitles and standard export formats (SRT/VTT/ASS) for editing tools.")
pdf.bullet("Uploading full videos to servers can raise privacy and bandwidth concerns.")

# 3. Key Features
pdf.section_title("3. Key Features")
pdf.bullet("Upload short video/audio clips (designed for 10-180 second reels).")
pdf.bullet("Automatic speech-to-text transcription using Sarvam AI.")
pdf.bullet("Supports Indian languages: Telugu, Hindi, Tamil, Kannada, Malayalam, and English (auto-detect available).")
pdf.bullet("Multiple output modes: native script, mixed/codemix, romanized/transliteration, and English translation.")
pdf.bullet("Word-timed captions: subtitles are broken into short chunks based on word timestamps.")
pdf.bullet("Live preview: captions appear on the video at the correct time.")
pdf.bullet("Karaoke-style active word highlight inside the current caption chunk.")
pdf.bullet("Clickable words: clicking a word seeks the video/audio to that word's time.")
pdf.bullet("Editable timeline: users can edit text, split/merge/nudge/move cues.")
pdf.bullet("Export options: SRT, VTT, and ASS subtitle files.")
pdf.bullet("Caption style settings: font, size, position, and words-per-line/chunk behavior.")

# 4. Tech Stack
pdf.section_title("4. Tech Stack")
pdf.subsection("Frontend")
pdf.bullet("Next.js (App Router) - React framework for UI and routing.")
pdf.bullet("React + TypeScript - component-based UI with strict typing.")
pdf.bullet("CSS Modules + global CSS variables - styling and theming.")
pdf.bullet("Lucide React - icons.")
pdf.subsection("Audio/Media Processing")
pdf.bullet("Browser APIs - read media file, decode audio, extract audio locally.")
pdf.bullet("Custom audio chunking - converts audio to 16 kHz mono WAV chunks under 1 MB.")
pdf.subsection("Backend/API")
pdf.bullet("Next.js API route (/api/transcribe) - server-side proxy to Sarvam API.")
pdf.bullet("Sarvam AI Speech-to-Text API - transcribes audio chunks.")
pdf.subsection("Testing/Quality")
pdf.bullet("Vitest - unit tests.")
pdf.bullet("ESLint + TypeScript typecheck - code quality and safety.")

# 5. How it works
pdf.section_title("5. How the Project Works (End-to-End Flow)")
pdf.body("1. User uploads a video/audio file in the browser.")
pdf.body("2. The app validates the file and checks duration/format constraints.")
pdf.body("3. Audio is extracted locally in the browser. The raw video is never uploaded.")
pdf.body("4. The extracted audio is converted into small chunks (16 kHz mono WAV, <1 MB, max 28s per chunk).")
pdf.body("5. Chunks are sent to the Next.js API route, which calls Sarvam Speech-to-Text API.")
pdf.body("6. Sarvam returns transcription results, including word timestamps when available.")
pdf.body("7. The app normalizes timestamps, merges chunk results, and builds subtitle cues.")
pdf.body("8. Cues are shown in a timeline and previewed on top of the media.")
pdf.body("9. User can edit captions, adjust style, and export SRT/VTT/ASS.")

# 6. Architecture
pdf.section_title("6. Simple Architecture")
pdf.body(
    "Frontend (Browser): handles upload, validation, local audio extraction, chunking, preview, timeline editing, "
    "and export generation."
)
pdf.body(
    "Backend (Next.js API Route): receives small audio chunks and securely calls Sarvam API using the server-side "
    "SARVAM_API_KEY. This keeps the API key hidden from the browser."
)
pdf.body(
    "External Service (Sarvam AI): performs speech-to-text and returns transcript/word timing data."
)

# 7. Important technical decisions
pdf.section_title("7. Important Technical Decisions")
pdf.subsection("Privacy-first design")
pdf.body("Raw media stays in the browser. Only small audio chunks go to the server/API, reducing privacy risk and upload size.")
pdf.subsection("Chunking for reliability")
pdf.body("Long audio is split into small chunks so requests stay within size/duration limits and are easier to retry if they fail.")
pdf.subsection("Word-timestamp based cue building")
pdf.body("Instead of showing long subtitle blocks, the app uses word timings to create short, readable 1-3 word cues. This improves sync and makes captions feel natural for reels.")
pdf.subsection("Progressive UX")
pdf.body("Transcription can show progress by chunks and update the UI as results arrive, so users don't wait blindly.")
pdf.subsection("Server-side API key")
pdf.body("The Sarvam API key is stored in environment variables and used only on the server, never exposed to client-side code.")

# 8. Challenges
pdf.section_title("8. Challenges and How I Solved Them")
pdf.bullet("Accurate timing: Speech timestamps can be slightly off. I used word-level timing logic, chunk boundary rules, gap handling, and configurable offset logic.")
pdf.bullet("Readable captions: Long captions are hard to read on reels. I built a cue chunker that limits words/chars/duration and breaks on pauses/punctuation.")
pdf.bullet("Large files/API limits: I chunked audio into small WAV pieces under API limits.")
pdf.bullet("Reliability: I added retry logic for failed chunks and handled partial progress.")
pdf.bullet("Privacy: I kept media processing local and sent only necessary audio chunks to the API.")

# 9. Deployment
pdf.section_title("9. Deployment and Security")
pdf.bullet("The project can be deployed on Vercel (good fit for Next.js).")
pdf.bullet("SARVAM_API_KEY must be stored as an environment variable in Vercel, not committed to GitHub.")
pdf.bullet(".env.local is ignored by .gitignore; .env.example is committed as a placeholder.")
pdf.bullet("Before pushing, verify secrets are not staged using git status.")

# 10. Interview talking points
pdf.section_title("10. Good Interview Talking Points")
pdf.body(
    "If asked 'What did you build?', say: I built CaptionStudios, a Next.js app that converts short "
    "Indian-language videos into editable, word-timed subtitles. It processes audio locally in the browser, "
    "sends only small chunks to Sarvam for transcription, and lets users preview, edit, and export subtitles "
    "in SRT, VTT, or ASS formats."
)
pdf.body(
    "If asked 'What makes it interesting?', say: The interesting part is combining privacy, usability, and "
    "timing accuracy. The app avoids uploading full videos, handles chunked transcription reliably, and uses "
    "word timestamps to generate short, reel-friendly captions."
)
pdf.body(
    "If asked 'What would you improve next?', say: I would add better speaker/noise robustness testing, "
    "optional caption burn-in/export video, user accounts/projects, multi-language UI, and better alignment "
    "correction tools for imperfect word timestamps."
)

# 11. Short Q&A
pdf.section_title("11. Quick Interview Q&A")
pdf.subsection("Q: Why not upload the whole video?")
pdf.body("A: It's heavier, slower, and less private. The app only needs audio for transcription, so extracting audio locally is more efficient.")
pdf.subsection("Q: Why use chunking?")
pdf.body("A: Chunking keeps requests within API limits, improves reliability, allows retries for only failed parts, and makes progress easier to show.")
pdf.subsection("Q: Where is the API key stored?")
pdf.body("A: In environment variables on the server/deployment platform. The browser never sees it.")
pdf.subsection("Q: How do you keep captions in sync?")
pdf.body("A: I use word timestamps from the transcription API, normalize them, build short cues, and render captions only during the cue's time range.")
pdf.subsection("Q: What formats can users export?")
pdf.body("A: SRT, VTT, and ASS.")

out = "D:/Captions/CaptionStudios_Interview_Guide.pdf"
pdf.output(out)
print(out)
