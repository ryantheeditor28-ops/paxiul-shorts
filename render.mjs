// Render driver: node render.mjs <stills/<prefix>|frames> "<frame spec>" [--w 1080 --h 1920]
//   node render.mjs stills/check "5,40,90"          -> stills/check_5.jpg ...
//   node render.mjs stills/thumb "300,600,900"      -> stills/thumb_300.jpg ...
//   node render.mjs frames "0-899"                  -> out/frames/f_000000.jpg ...
//   RESUME=1 node render.mjs frames "0-899"         -> skip frames that already exist
// Serves web/ over HTTP, drives headless Chromium (Playwright), screenshots the canvas per frame.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(ROOT, "web");
const MIME = {
  ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".wav": "audio/wav", ".mp4": "video/mp4", ".gltf": "model/gltf+json", ".glb": "model/gltf-binary",
};

const [target, spec] = process.argv.slice(2);
const argW = process.argv.indexOf("--w"), argH = process.argv.indexOf("--h");
const W = argW > -1 ? parseInt(process.argv[argW + 1]) : 1080;
const H = argH > -1 ? parseInt(process.argv[argH + 1]) : 1920;
const argS = process.argv.indexOf("--story");
const storyParam = argS > -1 ? process.argv[argS + 1] : "";
const nowm = process.argv.includes("--nowm");
if (!target || !spec) {
  console.error("usage: node render.mjs <stills/<prefix>|frames> \"<f,f,...|a-b>\" [--w N --h N]");
  process.exit(1);
}
const isFrames = target === "frames";
let outDir, prefix;
if (isFrames) { outDir = path.join(ROOT, "out", "frames"); prefix = "f"; }
else {
  const sub = target.replace(/^stills\/?/, "");
  outDir = path.join(ROOT, "stills");
  prefix = sub || "check";
}
fs.mkdirSync(outDir, { recursive: true });

const frames = [];
for (const part of spec.split(",")) {
  const m = part.match(/^(\d+)-(\d+)$/);
  if (m) for (let f = +m[1]; f <= +m[2]; f++) frames.push(f);
  else if (part.trim() !== "") frames.push(parseInt(part));
}

// ---------------------------------------------------------------- static server
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  p = p === "/" ? "/index.html" : p;
  let file = path.join(WEB, p);
  if (!file.startsWith(WEB)) { res.writeHead(403); res.end(); return; }
  // extensionless imports (stripped engine files say "./shade") -> try .js
  if (!path.extname(file) && fs.existsSync(file + ".js")) file += ".js";
  else if (!fs.existsSync(file) && fs.existsSync(file + ".js")) file += ".js";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/index.html?w=${W}&h=${H}${storyParam ? `&story=${storyParam}` : ""}${nowm ? "&nowm=1" : ""}`;

// ---------------------------------------------------------------- browser
const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-angle=gl",             // try GPUANGLE; falls back to SwiftShader if unavailable
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
    "--disable-dev-shm-usage",
  ],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(`[browser ${m.type()}]`, m.text().slice(0, 400)); });
page.on("pageerror", (e) => console.error("[pageerror]", String(e).slice(0, 600)));
page.on("requestfailed", (r) => console.log("[requestfailed]", r.url()));

await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
await page.waitForFunction("window.renderReady === true", null, { timeout: 120000 });
if (await page.evaluate("window.renderError !== undefined")) {
  console.error("init error:", await page.evaluate("window.renderError"));
  process.exit(1);
}
console.log(`engine ready: ${W}x${H}, ${frames.length} frame(s)`);

const canvas = await page.$("#canvas");
const box = await canvas.boundingBox();
const t0 = Date.now();
let done = 0;
for (const f of frames) {
  const name = isFrames ? `f_${String(f).padStart(6, "0")}.jpg` : `${prefix}_${f}.jpg`;
  const out = path.join(outDir, name);
  if (process.env.RESUME === "1" && fs.existsSync(out)) { done++; continue; }
  const ok = await page.evaluate((ff) => window.showFrame(ff), f);
  if (!ok || (await page.evaluate("window.renderError !== undefined"))) {
    console.error("render error at frame", f, await page.evaluate("window.renderError"));
    process.exit(1);
  }
  await page.screenshot({
    path: out, type: "jpeg", quality: isFrames ? 92 : 90,
    clip: { x: box.x, y: box.y, width: box.width, height: box.height },
  });
  done++;
  if (done % 10 === 0 || done === frames.length) {
    const dt = (Date.now() - t0) / 1000 / done;
    const etaMin = (dt * (frames.length - done)) / 60;
    console.log(`frame ${f} (${done}/${frames.length}) ${dt.toFixed(2)}s/f, eta ${etaMin.toFixed(1)} min`);
  }
}
await browser.close();
server.close();
console.log(`done: ${done} frame(s) -> ${outDir}`);
