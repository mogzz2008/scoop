# Scoop — the assigned page, one breath at a time

**AccessED Hacks 2026 entry · Understand · Interact · Connect**

Scoop turns a dense assigned page into breath-sized **phrase scoops** a student can **hear**, open in **plain language**, and **practice** — offline, on a shared phone, with no account.

- **Live demo:** https://mogzz2008.github.io/scoop/
- **Demo video (2:38, captioned):** YouTube link on the Devpost page (local render `video/demo.mp4`, not committed) · captions `video/demo.srt` · transcript `video/TRANSCRIPT.md`
- **Screenshots:** `docs/screenshots/`

## The learner, the task, the barrier

| | |
|---|---|
| **Learner** | A 9th–10th grader who is still learning English or has dyslexia, doing homework on a family member's phone, often with no Wi-Fi. |
| **Task** | Read an assigned history or science paragraph and answer text-dependent questions about it. |
| **Barrier** | The page is one wall of long sentences and academic words. "Explain this" apps need an account and a signal; a scanned PDF may not work with a screen reader. |

### Before → after (concrete example)

**Before:** *"In 1907, more than a million people arrived at Ellis Island, the busiest year in the station's history. After a long ocean crossing, families stepped into a vast hall and formed lines for a medical inspection that often lasted only a few minutes…"* — one block of text, three unfamiliar words, no audio, no network.

**After (in Scoop):**
1. The paragraph becomes 13 scoops, underlined with the U-shaped "scoop" mark teachers draw on paper. → / ← move between them; a live region announces "Scoop 4 of 13".
2. Tap **inspection** → *"A close look meant to find problems or decide if something passes a test."* (pronunciation: in-SPEC-tion).
3. Press **P** → the human-written plain line appears under the original: *"and stood in line for a health check that often took only a few minutes."*
4. Press **H** on a scoop that is still hard; it goes to the trail.
5. **Practice** keeps the passage on screen: tap the scoop that answers *"Which scoop tells you what a chalk mark could mean?"* — feedback names the exact supporting scoop.
6. The **trail** is a plain-text note (score, hard scoops, words opened) to copy to a teacher. Nothing leaves the device.
7. Airplane mode → reload → the lesson still opens (service-worker cache).

## Features

- **4 original lessons** (U.S. History, Biology, Civics, Earth Science) with 49 scoops, human plain-language lines, and 16 practice questions in 4 types (find-the-scoop, multiple choice, word bank, teach-back ordering).
- **131-entry original glossary** with short definitions and pronunciation hints.
- **Paste your own page:** phrase-splitting + glossary flags, clearly labeled as help, not a rewrite; practice is honestly withheld for custom text. Lessons can be exported/imported as JSON for teachers.
- **Hear scoop** with the device's built-in voices (Web Speech API) when available.
- **Reading preferences:** text size (MD/LG/XL), high-contrast mode, extra letter/line spacing, reduced motion, sound cues with mute — saved locally.
- **Keyboard first:** ←/→ (or J/K), Space/Enter, P, H, ?, Esc; visible focus rings; ≥44px targets; skip link; ARIA tabs and live regions.
- **Alive but calm:** a 60fps canvas backdrop of drifting motes (paused under reduced motion), animated SVG scoop marks, soft Web Audio cues (mutable).
- **Offline & light:** ~300 KB total, no framework, no tracking, no account. Self-hosted fonts (Atkinson Hyperlegible, Fraunces).

## Run it

```bash
npm install          # dev tools only (eslint, puppeteer-core, axe-core)
npm run serve        # http://127.0.0.1:8270 — or open public/ on any static host
npm run check        # lint + unit tests + headless Chrome E2E + axe accessibility audit
npm run video        # re-record the demo (needs Chrome + ffmpeg + Python numpy)
```

The app itself is plain static files in `public/`; GitHub Pages deploys that folder via `.github/workflows/pages.yml`.

## Testing evidence

- `npm test` — 30 Node unit tests (scooping, glossary segmentation, plain-language, practice scoring, storage, speech chunking, lesson-data integrity).
- `npm run lint` — ESLint, 0 errors / 0 warnings.
- `npm run qa:browser` — 91 headless-Chrome checks across desktop 1280×800, tablet 768×1024, mobile 390×844: full read → word → plain → hard → 4 practice answers → trail → paste flow, preferences, layout clipping; fails on any console error or failed request.
- `npm run qa:a11y` — axe-core WCAG 2.x A/AA/**AAA** + best-practice rules on 6 app states × desktop/mobile × default/high-contrast (24 audits): **0 violations**.

## Limits (honest)

- No home-language translation yet; supports are plain English + audio.
- Pasted pages get glossary help only — no AI rewrite, no generated questions.
- Speech depends on the voices the device ships with.
- No learning-outcome claims; this is a working prototype, not a study. Not yet tested with students.

## Credits & disclosure

- Built by **Mohammad Hoque** for AccessED Hacks 2026. All code, passages, plain-language lines, questions, and glossary definitions were written for this event; no pre-existing project was reused. All examples are synthetic — no student records.
- **AI assistance:** Grok Bot (AI coding assistant) helped implement, test, and record the demo.
- Fonts: Atkinson Hyperlegible (Braille Institute) and Fraunces — SIL Open Font License (`public/fonts/OFL-*.txt`).
- Demo music: original, synthesized in code (`scripts/soundtrack.py`) — no third-party audio.
- Dev tools: ESLint, Puppeteer-core, axe-core (MPL-2.0), FFmpeg.

## License

MIT — see `LICENSE`.
