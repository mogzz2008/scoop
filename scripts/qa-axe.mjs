// Runs axe-core (WCAG 2.x A/AA/AAA rules) against home, reader, practice, paste and about in default and high-contrast modes.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url || "/", "http://x").pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = normalize(join(root, rel));
  try { const body = readFileSync(file); res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
const tags = ["wcag2a", "wcag2aa", "wcag2aaa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
let total = 0;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]) {
  for (const contrast of [false, true]) {
    const page = await browser.newPage();
    await page.setViewport(vp);
    await page.goto(`${base}/`, { waitUntil: "networkidle0" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle0" });
    if (contrast) await page.click("#contrast-btn");
    await page.addScriptTag({ content: axeSource });
    const states = [
      ["home", async () => {}],
      ["reader+plain+word", async () => { await page.evaluate(() => { window.__scoop.openLesson("inspection-line"); window.__scoop.togglePlain(); }); await pause(200); await page.evaluate(() => document.querySelector("#scoop-list [data-head]")?.click()); }],
      ["practice", async () => { await page.evaluate(() => window.__scoop.setTab("practice")); }],
      ["trail", async () => { await page.evaluate(() => window.__scoop.setTab("trail")); }],
      ["paste", async () => { await page.evaluate(() => { location.hash = "#paste"; }); }],
      ["about", async () => { await page.evaluate(() => { location.hash = "#about"; }); }],
    ];
    for (const [label, go] of states) {
      await go();
      await pause(350);
      const result = await page.evaluate((t) => window.axe.run(document, { runOnly: { type: "tag", values: t } }), tags);
      const v = result.violations.filter((x) => x.id !== "region");
      total += v.length;
      console.log(`${v.length ? "FAIL" : "PASS"}  ${vp.name}${contrast ? "+contrast" : ""} ${label}: ${v.length} violations, ${result.passes.length} rules passed`);
      v.forEach((x) => console.log(`   - ${x.id} (${x.impact}): ${x.nodes.length} nodes — ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`));
    }
    await page.close();
  }
}
await browser.close();
server.close();
console.log(`axe total violations: ${total}`);
process.exit(total ? 1 : 0);
