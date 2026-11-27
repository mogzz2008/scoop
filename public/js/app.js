import { scoopText, passageFromScoops } from "./scoop.js";
import { indexGlossary, segmentText, flagWords } from "./glossary.js";
import { simplifyScoops, readingMeta } from "./plain.js";
import { gradeQuestion, scorePractice, trailNote, formatScore } from "./practice.js";
import {
  loadState,
  saveState,
  setPref,
  togglePin,
  pinsFor,
  recordTrail,
  trailFor,
} from "./storage.js";
import { createAudio } from "./audio.js";
import { createSpeech } from "./speech.js";
import { createBackdrop } from "./canvas.js";

const FONT_SCALES = ["md", "lg", "xl"];
const FONT_LABELS = { md: "medium", lg: "large", xl: "extra large" };

const $ = (id) => document.getElementById(id);

function setDualLabel(el, wide, narrow) {
  if (!el) return;
  el.innerHTML = `<span class="wide-label">${wide}</span><span class="narrow-label">${narrow}</span>`;
}

function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function now() {
  return Date.now();
}

const speech = createSpeech();
const audio = createAudio(() => Boolean(state.prefs.mute));

const session = {
  view: "home",
  tab: "read",
  lesson: null,
  scoopIndex: 0,
  showPlain: false,
  openWord: null,
  answers: {},
  questionIndex: 0,
  heard: new Set(),
  hard: new Set(),
  startedAt: 0,
  pasteDraft: null,
};

let lessons = [];
let glossary = [];
let glossaryMap = new Map();
let state = loadState();

function persist() {
  saveState(state);
}

function syncChrome() {
  const top = document.querySelector(".top");
  if (top) {
    document.documentElement.style.setProperty("--header-h", `${top.offsetHeight}px`);
  }
}

function resetScroll() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  const main = $("main");
  if (main) main.scrollTop = 0;
}

function applyPrefs() {
  const { fontScale, contrast, spacing, reduceMotion, mute } = state.prefs;
  document.body.classList.toggle("font-lg", fontScale === "lg");
  document.body.classList.toggle("font-xl", fontScale === "xl");
  document.body.classList.toggle("contrast-high", contrast === "high");
  document.body.classList.toggle("spacing-roomy", spacing === "roomy");
  document.body.classList.toggle("reduce-motion", reduceMotion);
  const muteBtn = $("mute-btn");
  muteBtn.setAttribute("aria-pressed", mute ? "true" : "false");
  muteBtn.textContent = mute ? "Sound off" : "Sound on";
  $("contrast-btn").setAttribute("aria-pressed", contrast === "high" ? "true" : "false");
  $("space-btn").setAttribute("aria-pressed", spacing === "roomy" ? "true" : "false");
  $("motion-btn").setAttribute("aria-pressed", reduceMotion ? "true" : "false");
  $("font-btn").setAttribute("aria-label", `Size ${fontScale.toUpperCase()}: text size ${FONT_LABELS[fontScale]}`);
  $("font-btn").textContent = `Size ${fontScale.toUpperCase()}`;
  syncChrome();
}

function showView(name) {
  session.view = name;
  for (const id of ["view-home", "view-lesson", "view-paste", "view-about"]) {
    const el = $(id);
    const on = id === `view-${name}`;
    el.classList.toggle("is-on", on);
    el.hidden = !on;
  }
  document.body.classList.toggle("in-lesson", name === "lesson");
  if (name === "home") history.replaceState(null, "", "#home");
  if (name === "paste") history.replaceState(null, "", "#paste");
  if (name === "about") history.replaceState(null, "", "#about");
  resetScroll();
  syncChrome();
}

function currentScoop() {
  return session.lesson?.scoops[session.scoopIndex] || null;
}

function renderLessonCards() {
  $("lesson-grid").innerHTML = lessons
    .map(
      (lesson) => `
      <button type="button" class="lesson-card" data-lesson="${esc(lesson.id)}">
        <div class="meta-row">
          <span class="chip">${esc(lesson.subject)}</span>
          <span class="chip">Grades ${esc(lesson.grade)}</span>
          <span class="chip">About ${esc(String(lesson.minutes))} min</span>
        </div>
        <h3>${esc(lesson.title)}</h3>
        <p>${esc(lesson.kicker)}. ${esc(lesson.barrier)}</p>
      </button>`,
    )
    .join("");
}

function scoopMarkup(scoop, options = {}) {
  const compact = Boolean(options.compact);
  const linkWords = options.words !== "marks";
  const parts = segmentText(scoop.text, glossaryMap)
    .map((part) => {
      if (!part.word) return esc(part.text);
      if (!linkWords) return `<span class="word-link">${esc(part.text)}</span>`;
      return `<button type="button" class="word-link" data-head="${esc(part.entry.head)}">${esc(part.text)}</button>`;
    })
    .join("");
  const heard = session.heard.has(scoop.id);
  const hard = session.hard.has(scoop.id);
  const current = session.lesson.scoops[session.scoopIndex]?.id === scoop.id;
  const cls = ["scoop", current ? "is-current" : "", heard ? "is-heard" : "", hard ? "is-hard" : ""]
    .filter(Boolean)
    .join(" ");
  return `
    <li>
      <div class="${cls}" data-scoop="${esc(scoop.id)}"${linkWords ? "" : ' role="button" tabindex="0"'} aria-current="${current ? "true" : "false"}">
        <span class="scoop-text">${parts}</span>
        <svg class="scoop-mark" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M3 3 C 30 12, 70 12, 97 3" fill="none" stroke="currentColor" stroke-width="${compact ? 4 : 3.2}" stroke-linecap="round"/>
        </svg>
      </div>
    </li>`;
}

function renderWordPanel() {
  const panel = $("word-panel");
  const entry = session.openWord;
  if (!entry || session.tab !== "read") {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }
  const pinned = pinsFor(state, session.lesson.id).includes(entry.head);
  panel.hidden = false;
  panel.innerHTML = `
    <p class="eyebrow">Academic word</p>
    <h2 class="as-h3">${esc(entry.head)}</h2>
    <p class="syllables">${esc(entry.syllables || "")}</p>
    <p>${esc(entry.def)}</p>
    <div class="hero-actions">
      <button type="button" class="btn ghost" id="hear-word">Hear word</button>
      <button type="button" class="btn primary" id="pin-word" aria-pressed="${pinned ? "true" : "false"}">${
        pinned ? "Unpin" : "Pin this word"
      }</button>
      <button type="button" class="btn ghost" id="close-word">Close</button>
    </div>`;
}

function renderPlain() {
  const box = $("plain-line");
  const scoop = currentScoop();
  if (!scoop || !session.showPlain || session.tab !== "read") {
    box.hidden = true;
    box.innerHTML = "";
    $("plain-btn").setAttribute("aria-pressed", "false");
    setDualLabel($("plain-btn"), "Show plain line", "Plain");
    return;
  }
  const kind = session.lesson.custom
    ? "Glossary help — not a full rewrite"
    : "Plain-language line";
  box.hidden = false;
  box.innerHTML = `<strong>${esc(kind)}</strong><span>${esc(scoop.plain || scoop.text)}</span>`;
  $("plain-btn").setAttribute("aria-pressed", "true");
  setDualLabel($("plain-btn"), "Hide plain line", "Plain");
}

function renderDots() {
  if (!session.lesson) return "";
  return `<div class="dots" aria-hidden="true">${session.lesson.scoops
    .map((scoop, i) => {
      const cls = ["dot", i === session.scoopIndex ? "is-current" : "", session.heard.has(scoop.id) ? "is-heard" : ""]
        .filter(Boolean)
        .join(" ");
      return `<span class="${cls}"></span>`;
    })
    .join("")}</div>`;
}

function renderRead() {
  if (!session.lesson) return;
  $("scoop-list").innerHTML = session.lesson.scoops.map((scoop) => scoopMarkup(scoop)).join("");
  const scoop = currentScoop();
  const n = session.scoopIndex + 1;
  const total = session.lesson.scoops.length;
  $("lesson-progress").innerHTML = `Scoop ${n} of ${total}${renderDots()}`;
  $("hard-btn").setAttribute("aria-pressed", session.hard.has(scoop.id) ? "true" : "false");
  setDualLabel(
    $("hard-btn"),
    session.hard.has(scoop.id) ? "Marked still hard" : "Mark as still hard",
    session.hard.has(scoop.id) ? "Hard on" : "Hard",
  );
  $("prev-btn").disabled = session.scoopIndex === 0;
  $("next-btn").disabled = session.scoopIndex === total - 1;
  renderPlain();
  renderWordPanel();
}

function practiceLocked() {
  return session.lesson?.custom || !session.lesson?.questions?.length;
}

function renderPractice() {
  const host = $("practice-panel");
  if (!session.lesson) return;
  if (practiceLocked()) {
    host.innerHTML = `
      <div class="practice-card">
        <h2 class="as-h3">Practice is written for the bundled lessons</h2>
        <p>This pasted page is ready to scoop, hear, and simplify. The four bundled lessons include text-dependent questions and a teach-back. You can still mark hard scoops and copy a trail.</p>
        <button type="button" class="btn primary" data-go-trail>Open the trail</button>
      </div>`;
    return;
  }
  const questions = session.lesson.questions;
  const q = questions[session.questionIndex];
  const existing = session.answers[q.id];
  const partialOrder = q.kind === "order" && (!Array.isArray(existing) || existing.length < q.cards.length);
  const graded = existing !== undefined && existing !== null && !partialOrder ? gradeQuestion(q, existing) : null;
  const score = scorePractice(questions, session.answers);
  const strip = `<ol class="scoop-list passage-strip" aria-label="Passage for reference">${session.lesson.scoops
    .map((scoop) => scoopMarkup(scoop, { compact: true, words: "marks" }))
    .join("")}</ol>`;

  let body = "";
  if (q.kind === "choice" || q.kind === "bank") {
    body = `<div class="choices">${q.choices
      .map((choice) => {
        const on = existing !== undefined && existing !== null && String(existing) === String(choice);
        let cls = "choice";
        if (on) cls += " is-on";
        if (graded && on && graded.correct) cls += " is-correct";
        if (graded && on && !graded.correct) cls += " is-wrong";
        return `<button type="button" class="${cls}" data-answer="${esc(choice)}">${esc(choice)}</button>`;
      })
      .join("")}</div>`;
  } else if (q.kind === "scoop") {
    body = `<p>Tap the scoop in the passage above that answers the question.</p>`;
  } else if (q.kind === "order") {
    const picked = Array.isArray(existing) ? existing : [];
    body = `<ol class="order">${q.cards
      .map((card) => {
        const idx = picked.indexOf(card.id);
        const on = idx !== -1;
        return `<li><button type="button" class="order-card ${on ? "is-on" : ""}" data-card="${esc(card.id)}">${
          on ? `${idx + 1}. ` : ""
        }${esc(card.text)}</button></li>`;
      })
      .join("")}</ol>
      <button type="button" class="btn ghost" id="clear-order">Clear order</button>`;
  }

  const feedback = graded
    ? `<div class="feedback ${graded.correct ? "" : "is-retry"}" id="practice-feedback">
        <p><strong>${graded.correct ? "Yes — the passage supports that." : "Not quite. Look back at the scoop."}</strong></p>
        <p>${esc(q.explain)}</p>
      </div>`
    : "";

  host.innerHTML = `
    <div class="practice-card">
      ${strip}
      <p class="eyebrow">Question ${session.questionIndex + 1} of ${questions.length}</p>
      <h2 class="as-h3">${esc(q.prompt)}</h2>
      ${body}
      ${feedback}
      <div class="hero-actions">
        <button type="button" class="btn ghost" id="prev-q" ${session.questionIndex === 0 ? "disabled" : ""}>Previous question</button>
        <button type="button" class="btn primary" id="next-q" ${session.questionIndex === questions.length - 1 ? "hidden" : ""}>Next question</button>
        ${session.questionIndex === questions.length - 1 ? `<button type="button" class="btn primary" data-go-trail>See the trail</button>` : ""}
      </div>
      <p class="paste-meta">${esc(formatScore(score))}</p>
    </div>`;
}

function buildTrail() {
  if (!session.lesson) return null;
  const seconds = session.startedAt ? Math.round((now() - session.startedAt) / 1000) : 0;
  const score = session.lesson.questions?.length ? scorePractice(session.lesson.questions, session.answers) : null;
  return {
    lessonTitle: session.lesson.title,
    heardCount: session.heard.size,
    scoopCount: session.lesson.scoops.length,
    pins: pinsFor(state, session.lesson.id).map((head) => ({ head })),
    hardScoops: [...session.hard],
    score,
    seconds,
  };
}

function renderTrail() {
  const host = $("trail-panel");
  if (!session.lesson) return;
  const trail = buildTrail();
  const note = trailNote(trail);
  host.innerHTML = `
    <div class="trail-card">
      <p class="eyebrow">A note you can keep or copy</p>
      <h2 class="as-h3">${esc(session.lesson.title)}</h2>
      <pre id="trail-note">${esc(note)}</pre>
      <div class="hero-actions">
        <button type="button" class="btn primary" id="copy-trail">Copy trail</button>
        <button type="button" class="btn ghost" id="export-lesson">Download lesson JSON</button>
        <button type="button" class="btn ghost" id="trail-home">Another lesson</button>
      </div>
      <p class="paste-meta" id="copy-status" aria-live="polite"></p>
    </div>`;
}

function renderAbout() {
  $("about-body").innerHTML = `
    <p>Scoop is a small tool for one specific barrier: a dense assigned page that a student has to finish after class, often on a shared or older phone, sometimes with no internet.</p>
    <h2 class="as-h3">Before and after</h2>
    <p>Before: a tenth-grade student who is still learning English, or who has dyslexia, gets a history or science paragraph as homework. The words sit in a wall. “Explain this” apps need an account and a signal. A printed PDF may not be readable by a screen reader.</p>
    <p>After: the same paragraph is walked scoop by scoop. Each scoop can be heard, opened in plain language, and used to answer questions that stay on the page. A trail lists pinned words and scoops that were still hard. Nothing is uploaded.</p>
    <h2 class="as-h3">What this prototype does not do</h2>
    <ul>
      <li>It does not translate into a home language. Plain English and audio are the supports in this version.</li>
      <li>Paste-your-own pages get glossary help, not a human rewrite, and they do not invent practice questions.</li>
      <li>Speech uses the device's voices when the browser provides them. Sound cues can be muted.</li>
      <li>No outcome statistics are claimed. Phrase scooping is a classroom fluency practice; this is a working prototype, not a study.</li>
    </ul>
    <h2 class="as-h3">Credits</h2>
    <p>Built by Mohammad Hoque for AccessED Hacks 2026, with AI assistance (Grok Bot) for implementation. Passages, plain-language lines, questions, and glossary definitions are original. Typography: Atkinson Hyperlegible (Braille Institute, SIL OFL) and Fraunces (Google Fonts, SIL OFL). No pre-existing project was reused.</p>
  `;
}

function setTab(tab) {
  session.tab = tab;
  speech.stop();
  for (const name of ["read", "practice", "trail"]) {
    const tabBtn = $(`tab-${name}`);
    const panel = $(`panel-${name}`);
    const on = name === tab;
    tabBtn.setAttribute("aria-selected", on ? "true" : "false");
    panel.hidden = !on;
    panel.classList.toggle("is-on", on);
  }
  if (tab === "read") renderRead();
  if (tab === "practice") renderPractice();
  if (tab === "trail") renderTrail();
  const panel = $(`panel-${tab}`);
  if (panel) panel.scrollTop = 0;
  saveTrail();
}

function saveTrail() {
  if (!session.lesson) return;
  state = recordTrail(state, session.lesson.id, buildTrail());
  persist();
}

function openLesson(lesson, options = {}) {
  session.lesson = lesson;
  session.tab = options.tab || "read";
  session.scoopIndex = 0;
  session.showPlain = false;
  session.openWord = null;
  session.answers = {};
  session.questionIndex = 0;
  session.heard = new Set();
  session.hard = new Set(trailFor(state, lesson.id)?.hardScoops || []);
  session.startedAt = now();
  $("lesson-kicker").textContent = `${lesson.subject} · ${lesson.kicker}`;
  $("lesson-title").textContent = lesson.title;
  showView("lesson");
  history.replaceState(null, "", `#lesson/${lesson.id}`);
  setTab(session.tab);
  audio.open();
}

function findLesson(id) {
  return lessons.find((lesson) => lesson.id === id) || (session.lesson?.id === id ? session.lesson : null);
}

function goHome() {
  speech.stop();
  session.lesson = null;
  showView("home");
  $("hero-title").focus?.();
}

function setScoop(index, options = {}) {
  if (!session.lesson) return;
  const next = Math.max(0, Math.min(session.lesson.scoops.length - 1, index));
  session.scoopIndex = next;
  if (!options.keepWord) session.openWord = null;
  if (session.tab === "read") renderRead();
  if (session.tab === "practice") renderPractice();
  if (options.scroll !== false) {
    const paper = $("paper");
    const current = paper?.querySelector(".scoop.is-current");
    if (paper && current) {
      const paperRect = paper.getBoundingClientRect();
      const currentRect = current.getBoundingClientRect();
      const target = paper.scrollTop + (currentRect.top - paperRect.top) - 20;
      paper.scrollTo({
        top: Math.max(0, target),
        behavior: state.prefs.reduceMotion ? "auto" : "smooth",
      });
    }
  }
  if (options.sound !== false) audio.scoop();
}

function hearScoop() {
  const scoop = currentScoop();
  if (!scoop) return;
  session.heard.add(scoop.id);
  const text = session.showPlain && scoop.plain ? scoop.plain : scoop.text;
  const ok = speech.speak(text);
  if (session.tab === "read") renderRead();
  else if (session.tab === "practice") renderPractice();
  if (!ok) {
    audio.scoop();
  }
  saveTrail();
}

function togglePlain() {
  session.showPlain = !session.showPlain;
  renderPlain();
  audio.click();
}

function toggleHard() {
  const scoop = currentScoop();
  if (!scoop) return;
  if (session.hard.has(scoop.id)) session.hard.delete(scoop.id);
  else session.hard.add(scoop.id);
  audio.pin();
  renderRead();
  saveTrail();
}

function openWord(head) {
  const entry = glossaryMap.get(head) || [...glossaryMap.values()].find((item) => item.head === head);
  if (!entry) return;
  session.openWord = entry;
  renderWordPanel();
  audio.click();
}

function answerQuestion(value, questionId) {
  if (!session.lesson || practiceLocked()) return;
  if (questionId) {
    const idx = session.lesson.questions.findIndex((item) => item.id === questionId);
    if (idx >= 0) session.questionIndex = idx;
  }
  const q = session.lesson.questions[session.questionIndex];
  session.answers[q.id] = value;
  const graded = gradeQuestion(q, value);
  if (graded.correct) audio.correct();
  else audio.retry();
  if (q.scoopId) {
    const idx = session.lesson.scoops.findIndex((scoop) => scoop.id === q.scoopId);
    if (idx >= 0) session.scoopIndex = idx;
  }
  renderPractice();
  saveTrail();
}

function toggleOrder(cardId) {
  const q = session.lesson.questions[session.questionIndex];
  const current = Array.isArray(session.answers[q.id]) ? [...session.answers[q.id]] : [];
  const at = current.indexOf(cardId);
  if (at >= 0) current.splice(at, 1);
  else current.push(cardId);
  session.answers[q.id] = current;
  if (current.length === q.cards.length) {
    const graded = gradeQuestion(q, current);
    if (graded.correct) audio.correct();
    else audio.retry();
  } else {
    audio.click();
  }
  renderPractice();
  saveTrail();
}

function lessonFromPaste(text) {
  const clean = text.trim();
  const scoops = simplifyScoops(scoopText(clean), glossaryMap);
  const meta = readingMeta(clean);
  const flags = flagWords(clean, glossaryMap);
  return {
    id: `custom-${now()}`,
    title: "A pasted page",
    kicker: "Glossary help — not a full rewrite",
    subject: "Your text",
    grade: "any",
    minutes: Math.max(8, Math.round(meta.words / 45) || 8),
    barrier: "A page you brought in to read on this device.",
    task: "Scoop, hear, and simplify this page.",
    passage: passageFromScoops(scoops) || clean,
    scoops,
    questions: [],
    custom: true,
    flagged: flags.map((flag) => flag.head),
    meta,
  };
}

function previewPaste() {
  const text = $("paste-text").value;
  const preview = $("paste-preview");
  const meta = $("paste-meta");
  if (!text.trim()) {
    meta.textContent = "Paste a passage to scoop it.";
    preview.hidden = true;
    session.pasteDraft = null;
    return;
  }
  const lesson = lessonFromPaste(text);
  session.pasteDraft = lesson;
  meta.textContent = `${lesson.meta.words} words in ${lesson.scoops.length} scoops. ${lesson.flagged.length} glossary words flagged. ${lesson.kicker}.`;
  preview.hidden = false;
  preview.innerHTML = `
    <ol class="scoop-list">${lesson.scoops
      .map((scoop) => `<li><p class="scoop-text">${esc(scoop.text)}</p><p class="paste-meta">${esc(scoop.plain)}</p></li>`)
      .join("")}</ol>
    <button type="button" class="btn primary" id="open-paste-lesson">Open as a lesson</button>`;
}

async function copyTrail() {
  const note = $("trail-note")?.textContent || "";
  try {
    await navigator.clipboard.writeText(note);
    $("copy-status").textContent = "Trail copied to the clipboard. It still lives only on this device until you paste it somewhere.";
  } catch (_err) {
    $("copy-status").textContent = "Copy was blocked by the browser. You can select the note and copy it yourself.";
  }
}

function downloadLesson() {
  if (!session.lesson) return;
  const blob = new Blob([JSON.stringify(session.lesson, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${session.lesson.id}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importLessonFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const lesson = JSON.parse(String(reader.result));
      if (!lesson?.scoops?.length || !lesson.title) throw new Error("missing scoops");
      lesson.scoops.forEach((scoop, i) => {
        scoop.id = scoop.id || `s${i + 1}`;
        scoop.plain = scoop.plain || scoop.text;
      });
      lesson.questions = lesson.questions || [];
      openLesson(lesson);
    } catch (_err) {
      $("paste-meta").textContent = "That file did not look like a Scoop lesson JSON.";
    }
  };
  reader.readAsText(file);
}

function cycleFont() {
  const i = FONT_SCALES.indexOf(state.prefs.fontScale);
  state = setPref(state, "fontScale", FONT_SCALES[(i + 1) % FONT_SCALES.length]);
  persist();
  applyPrefs();
  audio.click();
}

function updateOfflinePill(text, status) {
  const pill = $("offline-pill");
  pill.textContent = text;
  pill.dataset.state = status;
}

async function registerWorker() {
  if (!("serviceWorker" in navigator)) {
    updateOfflinePill(navigator.onLine ? "Live on this device" : "No service worker", navigator.onLine ? "online" : "offline");
    return;
  }
  try {
    await navigator.serviceWorker.register("./sw.js");
    updateOfflinePill("Ready offline after this visit", "ready");
  } catch (_err) {
    updateOfflinePill("Works in this tab", "online");
  }
}

function closeHelp() {
  $("help-dialog").hidden = true;
}

function openHelp() {
  $("help-dialog").hidden = false;
  $("help-close").focus();
}

function onKey(event) {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
  if (event.key === "Escape") {
    if (!$("help-dialog").hidden) {
      closeHelp();
      event.preventDefault();
      return;
    }
    if (session.openWord) {
      session.openWord = null;
      renderWordPanel();
      event.preventDefault();
    }
    return;
  }
  if (event.key === "?" && !typing) {
    openHelp();
    event.preventDefault();
    return;
  }
  if (typing || session.view !== "lesson" || session.tab !== "read") return;
  if (event.key === "ArrowRight" || event.key === "k" || event.key === "K") {
    setScoop(session.scoopIndex + 1);
    event.preventDefault();
  } else if (event.key === "ArrowLeft" || event.key === "j" || event.key === "J") {
    setScoop(session.scoopIndex - 1);
    event.preventDefault();
  } else if (event.key === " " || event.key === "Enter") {
    if (event.target.closest("button, a, textarea, input")) return;
    hearScoop();
    event.preventDefault();
  } else if (event.key === "p" || event.key === "P") {
    togglePlain();
    event.preventDefault();
  } else if (event.key === "h" || event.key === "H") {
    toggleHard();
    event.preventDefault();
  }
}

function routeFromHash() {
  const hash = location.hash.replace(/^#/, "");
  if (hash.startsWith("lesson/")) {
    const id = hash.slice(7);
    const lesson = findLesson(id);
    if (lesson) openLesson(lesson);
    return;
  }
  if (hash === "paste" || hash === "lessons") {
    if (hash === "paste") showView("paste");
    return;
  }
  if (hash === "about") {
    renderAbout();
    showView("about");
  }
}

function bind() {
  document.body.addEventListener("pointerdown", () => audio.unlock(), { once: true });
  document.addEventListener("keydown", onKey);

  $("brand-link").addEventListener("click", (event) => {
    event.preventDefault();
    goHome();
  });
  $("back-home").addEventListener("click", goHome);
  $("paste-back").addEventListener("click", goHome);
  $("about-link").addEventListener("click", (event) => {
    event.preventDefault();
    renderAbout();
    showView("about");
  });
  $("paste-open").addEventListener("click", () => {
    showView("paste");
    $("paste-text").focus();
  });
  $("mute-btn").addEventListener("click", () => {
    state = setPref(state, "mute", !state.prefs.mute);
    persist();
    applyPrefs();
  });
  $("contrast-btn").addEventListener("click", () => {
    state = setPref(state, "contrast", state.prefs.contrast === "high" ? "warm" : "high");
    persist();
    applyPrefs();
  });
  $("space-btn").addEventListener("click", () => {
    state = setPref(state, "spacing", state.prefs.spacing === "roomy" ? "comfy" : "roomy");
    persist();
    applyPrefs();
  });
  $("motion-btn").addEventListener("click", () => {
    state = setPref(state, "reduceMotion", !state.prefs.reduceMotion);
    persist();
    applyPrefs();
  });
  $("font-btn").addEventListener("click", cycleFont);

  $("lesson-grid").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-lesson]");
    if (!btn) return;
    const lesson = findLesson(btn.dataset.lesson);
    if (lesson) openLesson(lesson);
  });

  $("lesson-tabs").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-tab]");
    if (btn) setTab(btn.dataset.tab);
  });

  $("scoop-list").addEventListener("click", (event) => {
    const word = event.target.closest("[data-head]");
    if (word) {
      event.preventDefault();
      event.stopPropagation();
      openWord(word.dataset.head);
      return;
    }
    const scoop = event.target.closest("[data-scoop]");
    if (!scoop) return;
    const idx = session.lesson.scoops.findIndex((item) => item.id === scoop.dataset.scoop);
    if (idx >= 0) setScoop(idx);
  });

  $("hear-btn").addEventListener("click", hearScoop);
  $("plain-btn").addEventListener("click", togglePlain);
  $("hard-btn").addEventListener("click", toggleHard);
  $("prev-btn").addEventListener("click", () => setScoop(session.scoopIndex - 1));
  $("next-btn").addEventListener("click", () => setScoop(session.scoopIndex + 1));

  $("word-panel").addEventListener("click", (event) => {
    if (event.target.id === "close-word") {
      session.openWord = null;
      renderWordPanel();
    }
    if (event.target.id === "hear-word" && session.openWord) {
      speech.speak(session.openWord.head);
    }
    if (event.target.id === "pin-word" && session.openWord) {
      state = togglePin(state, session.lesson.id, session.openWord.head);
      persist();
      audio.pin();
      renderWordPanel();
    }
  });

  $("practice-panel").addEventListener("click", (event) => {
    if (event.target.closest("[data-go-trail]")) {
      setTab("trail");
      return;
    }
    const word = event.target.closest("[data-head]");
    if (word) {
      event.preventDefault();
      event.stopPropagation();
      openWord(word.dataset.head);
      setTab("read");
      return;
    }
    const scoop = event.target.closest("[data-scoop]");
    if (scoop) {
      const q = session.lesson.questions[session.questionIndex];
      if (q?.kind === "scoop") {
        answerQuestion(scoop.dataset.scoop);
        return;
      }
      const idx = session.lesson.scoops.findIndex((item) => item.id === scoop.dataset.scoop);
      if (idx >= 0) setScoop(idx, { sound: true });
      return;
    }
    const choice = event.target.closest("[data-answer]");
    if (choice) answerQuestion(choice.dataset.answer);
    const card = event.target.closest("[data-card]");
    if (card) toggleOrder(card.dataset.card);
    if (event.target.id === "clear-order") {
      const q = session.lesson.questions[session.questionIndex];
      delete session.answers[q.id];
      renderPractice();
    }
    if (event.target.id === "next-q") {
      session.questionIndex = Math.min(session.lesson.questions.length - 1, session.questionIndex + 1);
      renderPractice();
    }
    if (event.target.id === "prev-q") {
      session.questionIndex = Math.max(0, session.questionIndex - 1);
      renderPractice();
    }
  });

  $("trail-panel").addEventListener("click", (event) => {
    if (event.target.id === "copy-trail") copyTrail();
    if (event.target.id === "export-lesson") downloadLesson();
    if (event.target.id === "trail-home") goHome();
  });

  $("paste-scoop").addEventListener("click", previewPaste);
  $("paste-text").addEventListener("input", () => {
    if (session.pasteDraft) previewPaste();
  });
  $("paste-preview").addEventListener("click", (event) => {
    if (event.target.id === "open-paste-lesson" && session.pasteDraft) openLesson(session.pasteDraft);
  });
  $("paste-import").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) importLessonFile(file);
  });
  $("help-close").addEventListener("click", closeHelp);
  $("help-dialog").addEventListener("click", (event) => {
    if (event.target.id === "help-dialog") closeHelp();
  });
  window.addEventListener("hashchange", routeFromHash);
}

function expose() {
  window.__scoop = {
    openLesson: (id) => {
      const lesson = findLesson(id) || (id && lessons[0]);
      if (typeof id === "object") openLesson(id);
      else if (lesson) openLesson(lesson);
    },
    setTab,
    setScoop,
    hearScoop,
    togglePlain,
    toggleHard,
    answerQuestion,
    get session() {
      return session;
    },
    get lessons() {
      return lessons;
    },
  };
}

async function boot() {
  applyPrefs();
  bind();
  window.addEventListener("resize", syncChrome);
  syncChrome();
  createBackdrop($("backdrop"), () => state.prefs);
  const [lessonRes, glossaryRes] = await Promise.all([fetch("./data/lessons.json"), fetch("./data/glossary.json")]);
  if (!lessonRes.ok || !glossaryRes.ok) throw new Error("Could not load Scoop lesson data");
  const lessonData = await lessonRes.json();
  const glossaryData = await glossaryRes.json();
  lessons = lessonData.lessons;
  glossary = glossaryData.entries;
  glossaryMap = indexGlossary(glossary);
  renderLessonCards();
  renderAbout();
  expose();
  routeFromHash();
  registerWorker();
}

boot().catch((err) => {
  console.error(err);
  $("lesson-grid").innerHTML = `<p>Scoop could not load its lesson files. Check that data/lessons.json is available.</p>`;
});
