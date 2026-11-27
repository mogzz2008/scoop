// Records the Scoop demo walkthrough as timestamped PNG frames via the Chrome DevTools screencast.
// Frames are later resampled to 30fps CFR by ffmpeg (frame duplication only, no blending).
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const work = resolve(fileURLToPath(new URL("../video/work", import.meta.url)));
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2",
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  return new Promise((done) => {
    const server = createServer((req, res) => {
      let rel = decodeURIComponent(new URL(req.url || "/", "http://x").pathname);
      if (rel === "/__demo.html") { res.writeHead(200, { "Content-Type": TYPES[".html"] }); res.end(WRAPPER); return; }
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(root, rel));
      if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
      try {
        const body = readFileSync(file);
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(body);
      } catch { console.log(`404 ${rel}`); res.writeHead(404); res.end(); }
    });
    server.listen(0, "127.0.0.1", () => done({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const APP_H = 626;
const WRAPPER = `<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="./favicon.svg"><style>
@font-face{font-family:"Atkinson Hyperlegible";src:url("./fonts/atkinson-hyperlegible-latin-400-normal.woff2") format("woff2");font-weight:400}
@font-face{font-family:"Atkinson Hyperlegible";src:url("./fonts/atkinson-hyperlegible-latin-700-normal.woff2") format("woff2");font-weight:700}
@font-face{font-family:Fraunces;src:url("./fonts/fraunces-latin-700-normal.woff2") format("woff2");font-weight:700}
html,body{margin:0;height:100%;overflow:hidden;background:#1d140c}
#app{position:absolute;left:0;top:0;width:1280px;height:${APP_H}px;border:0;display:block;background:#FBF3E6}
</style></head><body><iframe id="app" title="Scoop" src="./"></iframe></body></html>`;
const OVERLAY_CSS = `
#demo-cap{position:fixed;left:0;right:0;top:${APP_H}px;bottom:0;z-index:99999;display:flex;align-items:center;justify-content:center;
  background:#1d140c;color:#fff8ec;font:700 22px/1.3 "Atkinson Hyperlegible",system-ui,sans-serif;padding:0 60px;text-align:center;border-top:3px solid #C45C12}
#demo-cap span{max-width:1120px}
#demo-cap[hidden]{display:flex}
#demo-cap b{color:#ffb36b}
#demo-keys{position:fixed;right:24px;top:92px;z-index:99999;display:flex;gap:8px}
.demo-key{background:#fff;border:2px solid #1d140c;border-bottom-width:5px;border-radius:10px;padding:6px 14px;
  font:700 20px/1 "Atkinson Hyperlegible",system-ui,sans-serif;color:#1d140c;animation:dk .9s ease forwards}
@keyframes dk{0%{transform:translateY(-6px);opacity:0}15%{transform:none;opacity:1}80%{opacity:1}100%{opacity:0}}
#demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;z-index:99998;
  background:rgba(196,92,18,.28);border:3px solid #C45C12;pointer-events:none;transition:transform .55s cubic-bezier(.3,.7,.2,1)}
#demo-cursor.tap{animation:tap .35s ease}
@keyframes tap{50%{box-shadow:0 0 0 14px rgba(196,92,18,.25)}}
#demo-card{position:fixed;inset:0;z-index:100000;background:#FBF3E6;display:flex;flex-direction:column;justify-content:center;
  padding:0 120px;color:#1d140c;font-family:"Atkinson Hyperlegible",system-ui,sans-serif}
#demo-card h1{font:700 76px/1.05 Fraunces,Georgia,serif;margin:0 0 18px}
#demo-card .k{color:#9a3f05;font-weight:700;letter-spacing:.12em;text-transform:uppercase;font-size:20px;margin:0 0 18px}
#demo-card p{font-size:28px;line-height:1.45;margin:0 0 14px;max-width:1000px}
#demo-card .row{display:flex;gap:18px;flex-wrap:wrap;margin-top:22px}
#demo-card .chip{background:#fff;border:2px solid #e7cfae;border-radius:999px;padding:10px 20px;font-size:22px;font-weight:700}
#demo-card .wall{font-size:19px;line-height:1.3;color:#3a2b1d;background:#fff;border:1px solid #e2d2bc;padding:22px 26px;border-radius:12px;max-width:1040px}
#demo-card .scoopmark{display:inline-block;width:120px;height:40px}
`;

async function main() {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const { server, base } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: "new",
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars", "--force-color-profile=srgb"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  // Warm the service worker cache and clear any saved state, then load the recording wrapper.
  await page.goto(`${base}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${base}/__demo.html`, { waitUntil: "networkidle0" });
  const app = page.frames().find((f) => f !== page.mainFrame());
  await app.waitForSelector("#lesson-grid .lesson-card");
  await app.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: OVERLAY_CSS });
  await page.evaluate(() => {
    const cap = document.createElement("div"); cap.id = "demo-cap"; cap.hidden = true; document.body.append(cap);
    const keys = document.createElement("div"); keys.id = "demo-keys"; document.body.append(keys);
    const cur = document.createElement("div"); cur.id = "demo-cursor"; cur.style.transform = "translate(1100px,560px)"; document.body.append(cur);
  });

  const cdp = await page.createCDPSession();
  const frames = [];
  let n = 0;
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = join(work, `f${String(n++).padStart(5, "0")}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });

  const cap = (html) => page.evaluate((h) => { const c = document.getElementById("demo-cap"); c.innerHTML = h ? `<span>${h}</span>` : ""; }, html);
  const keyChip = (label) => page.evaluate((l) => { const k = document.createElement("span"); k.className = "demo-key"; k.textContent = l; document.getElementById("demo-keys").append(k); setTimeout(() => k.remove(), 950); }, label);
  const press = async (key, label) => { await keyChip(label || key); await page.keyboard.press(key); };
  const card = (html) => page.evaluate((h) => { let c = document.getElementById("demo-card"); if (!h) { c?.remove(); return; } if (!c) { c = document.createElement("div"); c.id = "demo-card"; document.body.append(c); } c.innerHTML = h; }, html);
  const point = async (sel) => {
    await app.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "smooth" }), sel);
    await pause(500);
    const r = await app.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left + Math.min(b.width / 2, 60), y: b.top + b.height / 2 }; }, sel);
    await page.evaluate(({ x, y }) => { document.getElementById("demo-cursor").style.transform = `translate(${x}px,${y}px)`; }, r);
    await pause(650);
  };
  const tap = async (sel) => {
    await point(sel);
    await page.evaluate(() => { const c = document.getElementById("demo-cursor"); c.classList.remove("tap"); void c.offsetWidth; c.classList.add("tap"); });
    await app.$eval(sel, (el) => el.click());
    await pause(350);
  };
  const smoothScroll = (y) => app.evaluate((top) => window.scrollTo({ top, behavior: "smooth" }), y);
  const focusApp = () => app.evaluate(() => { window.focus(); document.activeElement?.blur(); });

  await cdp.send("Page.startScreencast", { format: "png", maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await pause(300);

  // 1. Title card
  await card(`<p class="k">AccessED Hacks 2026 · Understand · Interact · Connect</p>
    <svg class="scoopmark" viewBox="0 0 48 32"><path d="M6 10h36" stroke="#1d140c" stroke-width="2.4" stroke-linecap="round"/><path d="M8 14 C 24 30, 24 30, 40 14" fill="none" stroke="#C45C12" stroke-width="3" stroke-linecap="round"/></svg>
    <h1>Scoop</h1><p>The assigned page, one breath at a time — for the student who has fifteen minutes on a shared phone, often with no Wi-Fi.</p>
    <div class="row"><span class="chip">No account</span><span class="chip">Works offline</span><span class="chip">Keyboard first</span><span class="chip">Free &amp; open source</span></div>`);
  await pause(5200);

  // 2. Before
  await card(`<p class="k">Before</p><h1>A wall of text.</h1>
    <p class="wall">In 1907, more than a million people arrived at Ellis Island, the busiest year in the station's history. After a long ocean crossing, families stepped into a vast hall and formed lines for a medical inspection that often lasted only a few minutes. Doctors watched the way a person walked, looked for signs of contagious disease, and marked a coat with chalk if a second look was needed…</p>
    <p>Meet Amira: 14, still learning English, reading on her family's phone in a building with no Wi-Fi. One long sentence and three academic words — and the homework stops.</p>`);
  await pause(7800);
  await card(null);

  // 3. Home
  await cap("<b>After:</b> Scoop loads once, then works with <b>no network</b> — no account, nothing uploaded.");
  await pause(3000);
  await point("#offline-pill");
  await pause(1500);
  await smoothScroll(560);
  await cap("Four original classroom passages ship with human-written plain lines and practice questions.");
  await pause(3400);
  await smoothScroll(900);
  await pause(1400);
  await tap('#lesson-grid .lesson-card');
  await app.waitForSelector("#view-lesson.is-on");
  await pause(600);

  // 4. Keyboard scooping
  await cap("Each long sentence becomes <b>breath-sized scoops</b> — the U-shaped underline teachers draw on paper.");
  await pause(3200);
  await focusApp();
  await cap("Fully keyboard driven: <b>→</b> moves to the next scoop and a screen reader hears “Scoop 2 of 13”.");
  for (let i = 0; i < 3; i++) { await press("ArrowRight", "→"); await pause(1150); }
  await press("ArrowLeft", "←"); await pause(1100);
  await press("ArrowRight", "→"); await pause(900);

  // 5. Word help
  await cap("Tap an academic word for a short, kind definition — no dictionary detour.");
  await app.evaluate(() => window.__scoop.setScoop(2));
  await pause(700);
  await tap("#scoop-list [data-head]");
  await pause(3600);
  await press("Escape", "Esc");
  await pause(600);

  // 6. Plain line + hard
  await cap("Press <b>P</b> for a human-written <b>plain-language line</b> under the original — the original never disappears.");
  await press("p", "P");
  await pause(3600);
  await press("ArrowRight", "→"); await pause(1600);
  await cap("Press <b>H</b> to flag a scoop that is <b>still hard</b> — it goes to the teacher trail.");
  await press("h", "H");
  await pause(2600);

  // 7. Reading prefs
  await cap("Reading preferences: <b>larger text</b>, <b>AAA high contrast</b>, <b>extra spacing</b>, <b>reduced motion</b>, sound cues with mute.");
  await tap("#font-btn"); await pause(1300);
  await tap("#contrast-btn"); await pause(2400);
  await tap("#space-btn"); await pause(1900);
  await tap("#contrast-btn"); await pause(900);
  await tap("#space-btn"); await pause(500);
  await tap("#font-btn"); await tap("#font-btn"); await pause(900);

  // 8. Practice
  await cap("<b>Practice</b> keeps the passage in view: prove each answer from the page, not from memory.");
  await smoothScroll(0);
  await tap("#tab-practice");
  await app.waitForSelector("#panel-practice.is-on");
  await pause(1800);
  const answer = async () => {
    const q = await app.evaluate(() => window.__scoop.session.lesson.questions[window.__scoop.session.questionIndex]);
    if (q.kind === "scoop") await tap(`#panel-practice [data-scoop="${q.answer}"]`);
    else if (q.kind === "choice" || q.kind === "bank") {
      await app.evaluate((a) => {
        document.querySelectorAll("[data-demo-target]").forEach((el) => el.removeAttribute("data-demo-target"));
        [...document.querySelectorAll("[data-answer]")].find((el) => el.getAttribute("data-answer") === a).setAttribute("data-demo-target", "");
      }, q.answer);
      await tap("[data-demo-target]");
    } else if (q.kind === "order") {
      for (const id of q.answer) { await tap(`[data-card="${id}"]`); await pause(200); }
    }
    await app.waitForFunction(() => document.querySelector("#practice-feedback")?.textContent.includes("Yes"), { timeout: 8000 }).catch(() => {});
    await point("#practice-feedback");
    return q;
  };
  await answer(); await pause(2600);
  await cap("Feedback names the exact scoop that supports the answer — four question types, including teach-back order.");
  await tap("#next-q"); await pause(1000);
  await answer(); await pause(1800);
  await tap("#next-q"); await pause(1000);
  await answer(); await pause(1800);
  await tap("#next-q"); await pause(1200);
  await cap("Teach-back: put the events in order — the way a student would explain it to a friend.");
  await answer(); await pause(2600);

  // 9. Trail
  await cap("The <b>trail</b> is a plain note — score, hard scoops, words opened — to copy to a teacher. Saved only on this device.");
  await tap("[data-go-trail]");
  await app.waitForSelector("#panel-trail.is-on");
  await pause(1000);
  await point("#trail-note");
  await pause(3600);

  // 10. Paste
  await cap("Tonight's page isn't bundled? <b>Paste it.</b> Scoop phrases it and flags academic words — honestly labeled as help, not a rewrite.");
  await tap("#back-home");
  await app.waitForSelector("#view-home.is-on");
  await tap("#paste-open");
  await app.waitForSelector("#view-paste.is-on");
  await point("#paste-text");
  await app.type("#paste-text", "Photosynthesis is the process plants use to convert light energy into chemical energy. Chlorophyll absorbs light, and the plant produces glucose and releases oxygen as a significant byproduct.", { delay: 18 });
  await pause(500);
  await tap("#paste-scoop");
  await pause(2600);
  const hasOpen = await app.$("#open-paste-lesson");
  if (hasOpen) { await tap("#open-paste-lesson"); await pause(2600); }

  // 11. Offline proof
  await cap("Now the Wi-Fi drops. <b>Network: offline.</b> Reload…");
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await pause(1600);
  await app.goto(`${base}/#lesson/why-fever`, { waitUntil: "domcontentloaded" }).catch((e) => errors.push(`offline reload: ${e.message}`));
  await app.waitForSelector("#view-lesson.is-on", { timeout: 10000 }).catch(() => {});
  await cap("…and the lesson still opens. The <b>service worker</b> cached every file on the first visit — built for a phone with no data plan.");
  await pause(2000);
  await focusApp();
  await press("ArrowRight", "→"); await pause(1000);
  await press("p", "P"); await pause(3000);
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // 12. Help + about
  await cap("Press <b>?</b> anytime for keyboard help. Every control has a visible label and a 44px+ target.");
  await press("?", "?");
  await pause(3400);
  await press("Escape", "Esc");
  await pause(500);
  await cap("The About page states credits, AI assistance, and limits plainly.");
  await app.evaluate(() => { location.hash = "#about"; });
  await pause(800);
  await smoothScroll(240);
  await pause(3200);
  await cap(null);

  // 13. End card (solid, opaque hold)
  await card(`<p class="k">Built for AccessED Hacks 2026</p><h1>Scoop</h1>
    <p><b>Barrier removed:</b> a dense page, no Wi-Fi, a shared phone. <b>After:</b> hear it, plain it, prove it — offline.</p>
    <div class="row"><span class="chip">mogzz2008.github.io/scoop</span><span class="chip">github.com/mogzz2008/scoop</span></div>
    <p style="margin-top:26px;font-size:22px">By Mohammad Hoque · MIT licensed · Synthetic, original passages only</p>`);
  await pause(4500);

  await cdp.send("Page.stopScreencast");
  await pause(400);
  const end = Date.now() / 1000;
  frames.sort((a, b) => a.t - b.t);
  const lines = [];
  for (let i = 0; i < frames.length; i++) {
    const next = i + 1 < frames.length ? frames[i + 1].t : frames[i].t + 0.1;
    lines.push(`file '${frames[i].file}'`, `duration ${Math.max(0.001, next - frames[i].t).toFixed(4)}`);
  }
  lines.push(`file '${frames[frames.length - 1].file}'`);
  writeFileSync(join(work, "list.txt"), lines.join("\n") + "\n");
  writeFileSync(join(work, "meta.json"), JSON.stringify({ frames: frames.length, span: frames.at(-1).t - frames[0].t, errors, end }, null, 2));
  console.log(`frames=${frames.length} span=${(frames.at(-1).t - frames[0].t).toFixed(2)}s errors=${errors.length}`);
  errors.forEach((e) => console.log("  " + e));
  await browser.close();
  server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
