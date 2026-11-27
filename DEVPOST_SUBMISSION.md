# Devpost submission — AccessED Hacks 2026

- **Hackathon:** https://accessed-hacks.devpost.com/ (deadline Dec 20, 2026, 5:00 PM EST)
- **Prize to select:** AccessED Grand Prize ($225) — all entries are ranked for 1st/2nd/3rd/runners-up; there are no separate tracks. "Doors" this project addresses: **Understand**, **Interact**, **Connect**.
- **Team:** Mohammad Hoque (solo)

## Project name
Scoop

## Tagline (short pitch)
The assigned page, one breath at a time — hear it, plain it, prove it, offline on a shared phone.

## Links
- Live demo: https://mogzz2008.github.io/scoop/
- Source code: https://github.com/mogzz2008/scoop
- Demo video: <YOUTUBE_URL> (2:38, burned-in captions; transcript in repo `video/TRANSCRIPT.md`)
- Screenshots to upload: `docs/screenshots/01-home.png`, `02-reader.png`, `03-word.png`, `04-practice.png`, `05-trail.png`, `06-paste.png`, `08-home-contrast.png`, `09-home-mobile.png`, `10-reader-mobile.png`

---

## Inspiration
A lesson can't help someone who can't get through it. A lot of homework is still one dense paragraph: long sentences, three or four academic words, and questions that expect you to cite the text. For a 14-year-old still learning English, or a student with dyslexia, doing that homework on a parent's phone in an apartment with no Wi-Fi, the paragraph *is* the barrier. The help that exists usually needs an account, a data connection, or replaces the text with an AI summary, so the student never actually reads the assigned page.

Teachers already have a low-tech fix: they "scoop" a sentence, drawing a U-shaped arc under each phrase so it can be read in one breath. We wanted to put that move, plus a kind dictionary and a plain-language line, into a free page that keeps working offline.

## What it does
**Learner:** a 9th–10th grader who is learning English or has dyslexia, using a shared or older phone, often offline.
**Task:** read an assigned history/science paragraph and answer text-dependent questions.
**Barrier:** a wall of dense text with no audio, no plain-language support, and no network.

**Before → after (concrete):**
*Before:* "In 1907, more than a million people arrived at Ellis Island, the busiest year in the station's history. After a long ocean crossing, families stepped into a vast hall and formed lines for a medical inspection that often lasted only a few minutes…" is a single block of text on a 6-inch screen.
*After:* Scoop shows it as **13 scoops** with hand-drawn underlines. → moves to the next scoop, and a screen reader announces "Scoop 4 of 13". Tapping **inspection** opens a short card ("A close look meant to find problems or decide if something passes a test," in-SPEC-tion). **P** adds the human-written plain line *"and stood in line for a health check that often took only a few minutes"* under the original, which stays on screen. **H** flags a scoop as still hard. **Practice** keeps the passage in view and asks things like "Which scoop tells you what a chalk mark could mean?", and the feedback names the exact scoop that supports the answer. The **trail** is a plain-text note (score, hard scoops, words opened) the student can copy to a teacher. Then put the phone in airplane mode and reload: the lesson still opens.

**Features**
- 4 original lessons (U.S. History, Biology, Civics, Earth Science): 49 scoops, human plain-language lines, and 16 practice questions in 4 types (find-the-scoop, multiple choice, word bank, teach-back ordering).
- A 131-word original glossary with short definitions and pronunciation hints.
- **Paste your own page:** phrase splitting plus glossary flags. This is labeled as help, not a rewrite, and Scoop doesn't invent questions for custom text. Teachers can export/import lessons as JSON.
- **Hear scoop** uses the device's built-in voices.
- Reading preferences: text size, high contrast, extra spacing, reduced motion, and sound cues with a mute toggle, all saved on the device.
- Keyboard first: ←/→ (J/K), Space, P, H, ?, and Esc, with visible focus, 44px+ targets, a skip link, ARIA tabs, and live regions.
- Offline after the first visit (service worker). About 300 KB total, with no account, tracking, or uploads.

## How we built it
- Plain HTML, CSS, and JavaScript modules with no framework, so it loads fast on old phones and is easy for anyone to fork.
- The four bundled lessons use hand-authored scoops. For pasted pages, a scooping engine splits text at sentence ends, clause punctuation, and coordinating conjunctions, keeping each scoop between 4 and 12 words and handling abbreviations like "U.S." and "Dr.". A glossary segmenter matches multi-word terms first ("contagious disease"), then single words.
- Practice is scored by passage evidence (scoop IDs) instead of string matching, so feedback can point at the exact line.
- The service worker precaches every asset. `localStorage` keeps preferences, pinned words, and trails, and nothing goes to a server.
- A Canvas backdrop with drifting motes runs at 60fps and stops under reduced motion. Scoop marks are animated SVG, and the Web Audio cues are short filtered sine tones that can be muted.
- Typography is Atkinson Hyperlegible (designed by the Braille Institute for low-vision readers) for body text and Fraunces for headings, both self-hosted.
- Testing: Node's built-in test runner, ESLint, Puppeteer-driven headless Chrome E2E, and axe-core accessibility audits.

## Challenges we ran into
- **Splitting phrases without breaking meaning.** Naive splitting at every comma left fragments like "the busiest year". We tuned the rules so each scoop holds a full idea and is short enough to read in one breath, and we wrote unit tests to check that the scoops always rebuild the original passage exactly.
- **Being honest about pasted text.** It was tempting to auto-generate a "plain" rewrite. Instead, Scoop shows glossary help for pasted pages, says clearly that it isn't a rewrite, and holds back practice questions it can't vouch for.
- **Nested controls and screen readers.** Our first build put word buttons inside a clickable scoop. The axe audit flagged that as nested-interactive, so in the reader we made scoops non-interactive containers that you move through with the arrow keys and a live region.
- **Grading at the right moment.** Our teach-back ordering question first graded every partial pick, so a student saw "Not quite" after placing just one card. Now it waits until every card is placed, and an E2E check guards against regressions.
- **AAA contrast with a warm palette.** The ember-orange primary buttons measured 4.1:1. We darkened them to 7.5:1 so they pass WCAG AAA and still look warm.

## Accomplishments that we're proud of
- The whole path a learner takes (read, hear, define, simplify, flag, practice, trail) works fully offline.
- **0 axe-core violations** across WCAG 2.x A/AA/**AAA** plus best-practice rules: 6 app states × desktop and mobile × default and high contrast, 24 audits in total.
- 30/30 unit tests, ESLint with 0 warnings, and 91/91 headless-Chrome checks on desktop, tablet, and mobile, with 0 console errors and 0 failed requests.
- Everything can be done from the keyboard, and the feedback always points back to the text instead of saying "wrong".

## What we learned
- Accessibility is mostly about restraint: the original text stays, every label is visible, and one action happens at a time.
- "Plain language" only helps if it sits next to the original. Students still have to cite the assigned page.
- Automated audits (axe) caught real problems we missed by eye: heading order, mismatched accessible names, and nested buttons.
- Offline-first can be cheap. A small service worker and no framework add up to a whole learning tool in about 300 KB.

## What's next for Scoop
- Plain lines and glossary cards in home languages (Spanish, Bengali, Arabic, Haitian Creole), written and checked by bilingual educators.
- A teacher mode that turns a pasted passage into a reviewed lesson (scoops, plain lines, and questions) and shares it as one small JSON file or QR code.
- A pilot with ESL and resource-room teachers to measure time-on-task and answer accuracy before making any outcome claims.
- Dyslexia-friendly reading rulers and per-scoop audio recorded by teachers.

## Built With
html5, css3, javascript, service-workers, web-audio-api, web-speech-api, canvas, svg, localstorage, wcag, aria, atkinson-hyperlegible, node.js, eslint, puppeteer, axe-core, github-pages, ffmpeg

## Setup instructions (for judges)
Open https://mogzz2008.github.io/scoop/ on a phone or desktop. Pick **The Inspection Line**, then use → / P / H, tap an underlined word, open **Practice** and **Trail**. To test offline, load the page once, switch to airplane mode, and reload. To run it locally: `npm install && npm run serve`, or serve `public/` with any static server. Full QA: `npm run check`.

## Limitations
No home-language translation yet. Pasted pages get glossary help only. Speech depends on the device's voices. No learning-outcome claims, and it hasn't been tested with students yet.

## Credits, AI & pre-existing work
- Built by Mohammad Hoque for AccessED Hacks 2026. All code, passages, plain lines, questions, and glossary entries were written for this event, with **no pre-existing foundation**. All examples are synthetic, with no student data.
- **AI assistance:** Grok Bot (AI coding assistant) helped implement, test, and produce the captioned demo video.
- Fonts: Atkinson Hyperlegible (Braille Institute) and Fraunces, under the SIL Open Font License. Demo music was synthesized in code for this project. Dev tools: ESLint, Puppeteer-core, axe-core, FFmpeg.
