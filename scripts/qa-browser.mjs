import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function startServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(root, rel));
      if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end();
        return;
      }
      try {
        const st = statSync(file);
        if (st.isDirectory()) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(readFileSync(file));
      } catch (_err) {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolveServer({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

const VIEWPORTS = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const IGNORED_CONSOLE = /Download the React DevTools|third-party cookie will be blocked/i;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function inspectLayout(page) {
  return page.evaluate(() => {
    const skip = (el) =>
      el.classList.contains("sr-only") ||
      el.classList.contains("skip") ||
      el.closest(".sr-only, .skip, .file-btn") ||
      el.tagName === "SCRIPT" ||
      el.tagName === "STYLE" ||
      el.id === "backdrop";

    const clips = [];
    const shadows = [];
    const selectors = "h1,h2,h3,p,li,button,a,label,textarea,.scoop-text,.plain-line,.lead,.eyebrow,.feedback,.choice,.chip,.pill";
    for (const el of document.querySelectorAll(selectors)) {
      if (skip(el) || !(el.offsetWidth || el.offsetHeight || el.getClientRects().length)) continue;
      const style = getComputedStyle(el);
      if (el.scrollHeight > el.clientHeight + 1 && style.overflow !== "visible" && style.overflowY !== "visible" && style.overflowY !== "auto" && style.overflowY !== "scroll") {
        clips.push({
          text: (el.textContent || "").trim().slice(0, 80),
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        });
      }
      if (el.scrollHeight > el.clientHeight + 2 && style.overflowY === "hidden") {
        clips.push({
          text: (el.textContent || "").trim().slice(0, 80),
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          reason: "hidden",
        });
      }
      const shadow = style.textShadow;
      if (shadow && shadow !== "none") {
        const parts = shadow.split(/,(?![^(]*\))/);
        if (parts.length > 1) {
          shadows.push({ text: (el.textContent || "").trim().slice(0, 60), shadow });
        }
      }
    }
    return { clips, shadows };
  });
}

async function runViewport(browser, base, name, viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  const logs = [];
  const failures = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !IGNORED_CONSOLE.test(msg.text())) {
      logs.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => logs.push(`pageerror: ${err.message}`));
  page.on("requestfailed", (req) => {
    const url = req.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    failures.push(`${req.failure()?.errorText || "fail"} ${url}`);
  });
  page.on("response", (res) => {
    const url = res.url();
    if (res.status() >= 400 && url.startsWith(base)) failures.push(`HTTP ${res.status()} ${url}`);
  });

  const checks = [];
  const check = (ok, label) => {
    checks.push({ ok: Boolean(ok), label: `${name}: ${label}` });
  };

  await page.goto(`${base}/`, { waitUntil: "networkidle0", timeout: 30000 });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${base}/`, { waitUntil: "networkidle0", timeout: 30000 });
  await page.waitForSelector("#lesson-grid .lesson-card");
  await pause(200);

  const title = await page.title();
  check(title.includes("Scoop"), "title includes Scoop");
  const hero = await page.$eval("#hero-title", (el) => el.textContent);
  check(hero.toLowerCase().includes("one breath"), "hero line is visible");
  const cards = await page.$$eval("#lesson-grid .lesson-card", (els) => els.length);
  check(cards === 4, "four bundled lessons render");

  const clickId = (id) => page.$eval(`#${id}`, (el) => el.click());
  await clickId("mute-btn");
  const muted = await page.$eval("#mute-btn", (el) => el.getAttribute("aria-pressed"));
  check(muted === "true", "mute toggle presses on");
  await clickId("mute-btn");
  const unmuted = await page.$eval("#mute-btn", (el) => el.getAttribute("aria-pressed"));
  check(unmuted === "false", "mute toggle presses off");
  await clickId("mute-btn");

  await clickId("contrast-btn");
  const contrast = await page.$eval("body", (el) => el.classList.contains("contrast-high"));
  check(contrast, "high contrast class applies");
  await clickId("contrast-btn");

  await clickId("font-btn");
  const font = await page.$eval("body", (el) => el.classList.contains("font-lg") || el.classList.contains("font-xl"));
  check(font, "text size cycle applies");

  const firstCard = await page.$eval("#lesson-grid .lesson-card h3", (el) => el.textContent);
  check(firstCard.includes("Inspection Line"), "first lesson is The Inspection Line");
  await page.$eval("#lesson-grid .lesson-card", (el) => el.click());
  await page.waitForSelector("#view-lesson.is-on");
  const lessonTitle = await page.$eval("#lesson-title", (el) => el.textContent);
  check(lessonTitle.includes("Inspection Line"), "lesson view opens");
  const scoops = await page.$$eval("#scoop-list .scoop", (els) => els.length);
  check(scoops >= 8, "scoops render in the paper");

  await clickId("hear-btn");
  await pause(120);
  const heard = await page.$eval("#lesson-progress", (el) => el.textContent);
  check(/Scoop 1 of/.test(heard), "progress shows scoop 1");

  await clickId("plain-btn");
  await page.waitForSelector("#plain-line:not([hidden])");
  const plain = await page.$eval("#plain-line", (el) => el.textContent);
  check(/plain|glossary help/i.test(plain) && plain.length > 20, "plain line appears");

  await clickId("next-btn");
  const progress2 = await page.$eval("#lesson-progress", (el) => el.textContent);
  check(/Scoop 2 of/.test(progress2), "next scoop advances");

  const wordCount = await page.$$eval("#paper .word-link[data-head]", (els) => els.length);
  if (wordCount) {
    await page.$eval("#paper .word-link[data-head]", (el) => el.click());
    await page.waitForSelector("#word-panel:not([hidden])");
    const def = await page.$eval("#word-panel", (el) => el.textContent);
    check(def.length > 20, "word panel shows a definition");
    const pin = await page.$("#pin-word");
    if (pin) await pin.click();
    await page.click("#close-word");
  } else {
    check(false, "glossary word links are present");
  }

  await clickId("hard-btn");
  const hard = await page.$eval("#hard-btn", (el) => el.getAttribute("aria-pressed"));
  check(hard === "true", "mark as still hard toggles on");

  await clickId("tab-practice");
  await page.waitForSelector("#panel-practice.is-on");
  const prompt = await page.$eval("#practice-panel h2", (el) => el.textContent);
  check(prompt.length > 8, "first practice question is visible");

  // q1 is scoop type for inspection? Wait, questions order: q1 scoop, q2 choice, q3 bank, q4 order
  // For inspection-line q1 is scoop - "Which scoop tells you what a chalk mark could mean?" answer s7
  async function answerCurrent() {
    const q = await page.evaluate(() => window.__scoop.session.lesson.questions[window.__scoop.session.questionIndex]);
    if (q.kind === "scoop") {
      await page.waitForSelector(`#panel-practice [data-scoop="${q.answer}"]`);
      await page.$eval(`#panel-practice [data-scoop="${q.answer}"]`, (el) => el.click());
    } else if (q.kind === "choice" || q.kind === "bank") {
      await page.waitForSelector("[data-answer]");
      await page.evaluate((answer) => {
        const btn = [...document.querySelectorAll("[data-answer]")].find((el) => el.getAttribute("data-answer") === answer);
        if (!btn) throw new Error(`missing answer button: ${answer}`);
        btn.click();
      }, q.answer);
    } else if (q.kind === "order") {
      for (const [i, id] of q.answer.entries()) {
        await page.$eval(`[data-card="${id}"]`, (el) => el.click());
        await pause(40);
        if (i === 0) {
          const early = await page.$("#practice-feedback");
          check(!early, "teach-back waits for every card before grading");
        }
      }
    }
    await page.waitForFunction(() => document.querySelector("#practice-feedback")?.textContent.includes("Yes"), { timeout: 8000 });
    return q;
  }

  const q1 = await answerCurrent();
  check(Boolean(q1), "first practice answer is accepted");
  await page.click("#next-q");
  await pause(80);
  const q2 = await answerCurrent();
  check(q2.id === "q2", "second practice question is scored");
  await page.click("#next-q");
  await pause(80);
  const q3 = await answerCurrent();
  check(q3.id === "q3", "third practice question is scored");
  await page.click("#next-q");
  await pause(80);
  const q4 = await answerCurrent();
  check(q4.kind === "order", "fourth question is the teach-back order");

  await page.click("[data-go-trail]");
  await page.waitForSelector("#panel-trail.is-on");
  const trail = await page.$eval("#trail-note", (el) => el.textContent);
  check(/Inspection Line/.test(trail) && /3 of 4|4 of 4/.test(trail), "trail note includes lesson and practice score");

  await clickId("back-home");
  await page.waitForSelector("#view-home.is-on");

  await clickId("paste-open");
  await page.waitForSelector("#view-paste.is-on");
  await page.type(
    "#paste-text",
    "A significant theory can require students to analyze a complex process. Researchers evaluate the outcome and identify the primary factor.",
  );
  await page.click("#paste-scoop");
  await page.waitForSelector("#paste-preview:not([hidden])");
  const pasteMeta = await page.$eval("#paste-meta", (el) => el.textContent);
  check(/scoops/.test(pasteMeta) && /glossary/i.test(pasteMeta), "paste mode reports scoops and glossary flags");
  await page.click("#open-paste-lesson");
  await page.waitForSelector("#view-lesson.is-on");
  const pasteTitle = await page.$eval("#lesson-title", (el) => el.textContent);
  check(pasteTitle.includes("pasted page"), "pasted page opens as a lesson");

  await clickId("tab-practice");
  await page.waitForFunction(() => document.querySelector("#panel-practice")?.classList.contains("is-on"));
  const customNote = await page.$eval("#practice-panel", (el) => el.textContent);
  check(/bundled lessons/.test(customNote), "custom lesson honestly defers written practice");

  await clickId("back-home");
  await page.waitForSelector("#view-home.is-on");
  await clickId("about-link");
  await page.waitForSelector("#view-about.is-on");
  const about = await page.$eval("#about-body", (el) => el.textContent);
  check(/does not translate/.test(about) && /Mohammad Hoque/.test(about), "about page lists limits and credits");

  const layout = await inspectLayout(page);
  check(layout.clips.length === 0, `no clipped text boxes (${layout.clips.length})`);
  check(layout.shadows.length === 0, `no doubled text shadows (${layout.shadows.length})`);
  if (layout.clips.length) {
    logs.push(`clips: ${JSON.stringify(layout.clips)}`);
  }
  if (layout.shadows.length) {
    logs.push(`shadows: ${JSON.stringify(layout.shadows)}`);
  }

  // Revisit home at this viewport for layout after font change
  await page.click("#brand-link");
  await page.waitForSelector("#view-home.is-on");
  const homeLayout = await inspectLayout(page);
  check(homeLayout.clips.length === 0, "home has no clipped text boxes");
  check(homeLayout.shadows.length === 0, "home has no doubled text shadows");

  if (name === "desktop") {
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    await pause(80);
    const compact = await inspectLayout(page);
    check(compact.clips.length === 0, "desktop 1280x720 has no clipped text boxes");
    await page.setViewport(viewport);
  }

  await page.close();
  return { checks, logs, failures };
}

async function main() {
  const { server, base } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
  const all = [];
  try {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
      all.push(await runViewport(browser, base, name, viewport));
    }
  } finally {
    await browser.close();
    server.close();
  }

  const checks = all.flatMap((r) => r.checks);
  const logs = all.flatMap((r) => r.logs);
  const failures = all.flatMap((r) => r.failures);
  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.filter((c) => !c.ok);

  for (const c of checks) {
    console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.label}`);
  }
  if (logs.length) {
    console.log("Console / page errors:");
    logs.forEach((l) => console.log(`  ${l}`));
  }
  if (failures.length) {
    console.log("Network failures:");
    failures.forEach((l) => console.log(`  ${l}`));
  }
  console.log(`${passed}/${checks.length} checks passed across desktop, tablet, and mobile.`);
  if (failed.length || logs.length || failures.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
