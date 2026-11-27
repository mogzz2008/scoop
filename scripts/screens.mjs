import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const outDir = resolve(fileURLToPath(new URL("../docs/screenshots", import.meta.url)));
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(root, rel));
      if (!file.startsWith(root)) {
        res.writeHead(403); res.end(); return;
      }
      try {
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(readFileSync(file));
      } catch (_err) {
        res.writeHead(404); res.end();
      }
    });
    server.listen(0, "127.0.0.1", () => resolveServer({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
  const file = join(outDir, `${name}.png`);
  await pause(350);
  await page.screenshot({ path: file, type: "png" });
  const buf = readFileSync(file);
  if (buf.length < 8000) throw new Error(`${name} looks empty (${buf.length} bytes)`);
  console.log(`wrote ${file} (${buf.length} bytes)`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const { server, base } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch (_err) { /* empty */ } });
    await page.goto(`${base}/`, { waitUntil: "load", timeout: 30000 });
    await page.waitForSelector("#lesson-grid .lesson-card");
    await page.$eval("#mute-btn", (el) => el.click());
    await shot(page, "01-home");

    await page.click("#lesson-grid .lesson-card");
    await page.waitForSelector("#view-lesson.is-on");
    await page.waitForSelector("#lesson-title");
    await page.$eval("#plain-btn", (el) => el.click());
    await page.waitForSelector("#plain-line:not([hidden])");
    await pause(280);
    await shot(page, "02-reader");

    const word = await page.$(".word-link");
    if (word) await word.click();
    await page.waitForSelector("#word-panel:not([hidden])");
    await pause(200);
    await shot(page, "03-word");

    await page.$eval("#close-word", (el) => el.click());
    await page.$eval("#tab-practice", (el) => el.click());
    await page.waitForSelector("#panel-practice.is-on");
    await page.waitForFunction(() => window.__scoop.session.lesson.questions[0].kind);
    const q1 = await page.evaluate(() => window.__scoop.session.lesson.questions[0]);
    if (q1.kind === "scoop") {
      await page.$eval(`#panel-practice [data-scoop="${q1.answer}"]`, (el) => el.click());
    }
    await page.waitForSelector("#practice-feedback");
    await pause(200);
    await shot(page, "04-practice");

    await page.evaluate(() => {
      const app = window.__scoop;
      const lesson = app.session.lesson;
      for (const q of lesson.questions) app.answerQuestion(q.answer, q.id);
      app.setTab("trail");
      window.scrollTo(0, 0);
    });
    await page.waitForSelector("#panel-trail.is-on");
    await pause(250);
    await shot(page, "05-trail");

    await page.$eval("#brand-link", (el) => el.click());
    await page.waitForSelector("#view-home.is-on");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.$eval("#paste-open", (el) => el.click());
    await page.waitForSelector("#view-paste.is-on");
    await page.type("#paste-text", "A significant theory can require students to analyze a complex process in context.");
    await page.$eval("#paste-scoop", (el) => el.click());
    await page.waitForSelector("#paste-preview:not([hidden])");
    await pause(200);
    await shot(page, "06-paste");

    await page.$eval("#about-link", (el) => el.click());
    await page.waitForSelector("#view-about.is-on");
    await pause(200);
    await shot(page, "07-about");

    await page.$eval("#brand-link", (el) => el.click());
    await page.waitForSelector("#view-home.is-on");
    await page.$eval("#contrast-btn", (el) => el.click());
    await pause(200);
    await shot(page, "08-home-contrast");

    const mobile = await browser.newPage();
    await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await mobile.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch (_err) { /* empty */ } });
    await mobile.goto(`${base}/`, { waitUntil: "load", timeout: 30000 });
    await mobile.waitForSelector("#lesson-grid .lesson-card");
    await mobile.$eval("#mute-btn", (el) => el.click());
    await shot(mobile, "09-home-mobile");

    await mobile.click("#lesson-grid .lesson-card");
    await mobile.waitForSelector("#view-lesson.is-on");
    await mobile.$eval("#plain-btn", (el) => el.click());
    await pause(250);
    await shot(mobile, "10-reader-mobile");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
