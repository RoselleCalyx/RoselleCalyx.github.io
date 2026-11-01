#!/usr/bin/env node
/* Render cv.html to assets/cv.pdf with the website's published content.

   The page is served from this checkout, so template changes render at once.
   The content service only answers the site's own origin, so its read is
   proxied here with that origin; nothing else leaves the machine.

   Usage: node scripts/build-cv.cjs [--force] [--allow-static]
     --force         write the PDF even when the CV has not changed
     --allow-static  accept the checked-in defaults if the service is unreachable
   CV_PDF chooses another output path (the fingerprint is written beside it).
   Needs puppeteer-core (NODE_PATH) and Chrome (CHROME_PATH or a usual location). */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const puppeteer = require("puppeteer-core");

const ROOT = path.join(__dirname, "..");
const PDF = path.resolve(process.env.CV_PDF || path.join(ROOT, "assets/cv.pdf"));
const STAMP = PDF.replace(/\.pdf$/, "") + ".fingerprint";
const ORIGIN = process.env.CV_SITE_ORIGIN || "https://rosellecalyx.github.io";
const args = new Set(process.argv.slice(2));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };

function chrome() {
  const candidates = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"];
  const found = candidates.find(file => file && fs.existsSync(file));
  if (!found) throw new Error("Chrome was not found. Set CHROME_PATH.");
  return found;
}

function serve() {
  const server = http.createServer((request, response) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(request.url, "http://x").pathname)));
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function main() {
  const server = await serve();
  const local = "http://127.0.0.1:" + server.address().port;
  const browser = await puppeteer.launch({ executablePath: chrome(), headless: true, args: ["--no-sandbox", "--font-render-hinting=none"] });
  try {
    const page = await browser.newPage();
    page.on("console", message => { if (message.type() === "error") console.error("[page]", message.text()); });
    await page.setRequestInterception(true);
    page.on("request", async request => {
      const url = new URL(request.url());
      if (url.pathname !== "/api/site-content" || request.method() !== "GET") return request.continue();
      try {
        const reply = await fetch(url, { headers: { Origin: ORIGIN, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
        await request.respond({ status: reply.status, contentType: "application/json; charset=utf-8",
          headers: { "Access-Control-Allow-Origin": local, "Cache-Control": "no-store" }, body: await reply.text() });
      } catch (error) {
        console.error("Content service unreachable:", error.message);
        request.abort();
      }
    });
    await page.emulateMediaType("print");
    await page.goto(local + "/cv.html", { waitUntil: "load" });
    await page.waitForFunction(() => document.documentElement.dataset.cvState, { timeout: 30000 });
    const state = await page.evaluate(() => ({ ...document.documentElement.dataset, title: document.title,
      html: document.getElementById("cv").outerHTML + document.getElementById("cv-page-style").textContent }));
    if (state.cvState !== "ready") throw new Error("The CV page reported an error.");
    if (state.cvSource !== "cloud" && !args.has("--allow-static")) throw new Error("Published content was unavailable; the PDF was left unchanged.");

    const fingerprint = crypto.createHash("sha256").update(state.html).update(fs.readFileSync(path.join(ROOT, "css/cv.css"))).digest("hex");
    const previous = fs.existsSync(STAMP) ? fs.readFileSync(STAMP, "utf8").trim() : "";
    if (fingerprint === previous && fs.existsSync(PDF) && !args.has("--force")) { console.log("CV unchanged (" + state.cvSource + ")."); return; }

    await page.pdf({ path: PDF, preferCSSPageSize: true, printBackground: true, tagged: true, outline: false });
    fs.writeFileSync(STAMP, fingerprint + "\n");
    console.log("Wrote " + path.relative(ROOT, PDF) + " from " + state.cvSource + " content: " + state.title);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error.message || error); process.exit(1); });
