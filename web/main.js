// Generic render harness. index.html loads this; render.mjs drives it frame by frame.
// Pipeline per frame: story.update -> camera -> scene render (HalfFloat RT + depth) ->
// ink outlines -> DOF -> NEUTRAL tone map + grade -> canvas (Playwright screenshots it).
import * as THREE from "three";
import { Ink, NOINK } from "./ink.js";
import { Post } from "./post.js";

// story module: default "story.js", ?story=cast for the cast sheet, ?story=gen for the
// data-driven daily generator (story_gen.js + gen_data.js from scripts/director.py)
const storyParam = new URLSearchParams(location.search).get("story");
const storyUrl = storyParam === "cast" ? "./test.js" : storyParam === "gen" ? "./story_gen.js" : "./story.js";

const qs = new URLSearchParams(location.search);
const WIDTH = parseInt(qs.get("w") || "1080", 10);
const HEIGHT = parseInt(qs.get("h") || "1920", 10);

let renderer, scene, camera, ink, post, ctx;
let story;

async function init() {
  story = await import(storyUrl);
  const canvas = document.getElementById("canvas");
  canvas.width = WIDTH; canvas.height = HEIGHT;
  document.body.style.width = WIDTH + "px";
  document.body.style.height = HEIGHT + "px";

  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // final pass does the sRGB encode
  renderer.toneMapping = THREE.NoToneMapping;             // final pass does NEUTRAL
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, WIDTH / HEIGHT, 0.1, 1500);
  camera.layers.enable(NOINK);

  ink = new Ink(scene, camera);
  post = new Post(renderer, scene, camera);
  window.__dbg = { story, camera, scene };   // probe handle for debug sessions
  ink.setSize(WIDTH, HEIGHT);
  post.setSize(WIDTH, HEIGHT);

  ctx = story.buildWorld(scene) || {};
  ctx.camera = camera;
  ctx.scene = scene;
  try { wmLogo = await loadImage("paxiul_logo.png"); } catch { wmLogo = null; }
  window.renderReady = true;
}

/** render one frame; Playwright screenshots the canvas afterwards */
function showFrame(f) {
  try {
    // 1) pose characters/props (cards are drawn but NOT yet billboarded)
    story.update(f, ctx);
    post.setLight(story.lightAt ? story.lightAt(f) : "day");
    // 2) camera for THIS frame, from this frame's state
    const c = story.camAt(f);
    camera.position.set(c.pos.x, c.pos.y, c.pos.z);
    camera.lookAt(c.look.x, c.look.y, c.look.z);
    if (c.roll) camera.rotateZ((c.roll * Math.PI) / 180);
    camera.fov = c.fov;
    camera.updateProjectionMatrix();
    if (ctx.kick) { camera.position.x += ctx.kick[0]; camera.position.y += ctx.kick[1]; }
    // 3) NOW billboard the cards toward the final camera
    for (const a of ctx.actors || []) a.billboard(camera);
    // 4) render chain
    renderer.setRenderTarget(rtMain);
    renderer.clear();
    renderer.render(scene, camera);
    ink.render(renderer, rtMain);
    const dof = story.dofAt ? story.dofAt(f) : {};
    if (story.focusAt) dof.focus = story.focusAt(f);
    if (story.flashAt) dof.flash = story.flashAt(f);
    if (qs.get("nodof") === "1") dof.strength = 0;
    post.render(renderer, rtMain, dof);
    // 5) watermark overlay (baked into the frame; ?nowm=1 to preview without)
    if (qs.get("nowm") !== "1") {
      if (!wm) wm = ensureWM();
      if (!wm.drawn) { drawWM(); wm.drawn = true; wm.tex.needsUpdate = true; }
      const a = wmAlphaAt(f);
      wm.mat.opacity = a;
      if (a > 0) {
        renderer.autoClear = false;
        renderer.render(wm.scn, wm.cam);
        renderer.autoClear = true;
      }
    }
    return true;
  } catch (e) {
    window.renderError = String(e && e.stack || e);
    throw e;
  }
}

let rtMain = null;

// ---------------------------------------------------------------- watermark
// brand mark baked into every frame (theft deterrent): the circular Paxiul Stories
// logo (paxiul_logo.png, alpha-cropped) + ink-outlined "Paxiul" word, centered at
// 3/4 frame height. It breathes: 0.5s fade in, 2s hold, 0.5s fade out, 5s dark,
// repeat. Peak opacity 25% (wmAlphaAt below scales the pre-rendered mark).
let wm = null;
let wmLogo = null;

// breathing cycle (30 fps film time)
const WM_FADE = 0.5, WM_HOLD = 2.0, WM_OFF = 5.0, WM_PEAK = 0.25, WM_FPS = 30;
function wmAlphaAt(f) {
  const p = (f / WM_FPS) % (WM_FADE * 2 + WM_HOLD + WM_OFF);   // 8s cycle
  if (p < WM_FADE) return WM_PEAK * (p / WM_FADE);             // fade in
  if (p < WM_FADE + WM_HOLD) return WM_PEAK;                   // hold 2s
  if (p < WM_FADE * 2 + WM_HOLD) return WM_PEAK * (1 - (p - WM_FADE - WM_HOLD) / WM_FADE); // fade out
  return 0;                                                    // 5s dark
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}
function ensureWM() {
  const cv = document.createElement("canvas");
  cv.width = WIDTH; cv.height = HEIGHT;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const scn = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  quad.renderOrder = 999;
  scn.add(quad);
  return { cv, g: cv.getContext("2d"), tex, scn, cam, mat: quad.material, drawn: false };
}

// draw the mark ONCE at full strength; wmAlphaAt breathes the quad's opacity per frame
function drawWM() {
  const g = wm.g, W = WIDTH, H = HEIGHT;
  g.clearRect(0, 0, W, H);
  const fs = Math.round(H * 0.026);          // ~50px at 1920
  const ink = "rgba(36,23,38,1)";
  const fill = "rgba(255,255,255,1)";
  g.font = `bold ${fs}px "Arial Black", Arial, sans-serif`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  const tw = g.measureText("Paxiul").width;
  const lh = wmLogo ? Math.round(fs * 1.6) : 0;  // badge diameter ~80px at 1920
  const gap = wmLogo ? Math.round(fs * 0.3) : 0;
  const totalW = lh + gap + tw;
  const x0 = (W - totalW) / 2;               // horizontally centered
  const cy = H * 0.75;                       // mark center at 3/4 frame height
  if (wmLogo) g.drawImage(wmLogo, x0, cy - lh / 2, lh, lh);
  const tx = x0 + lh + gap;
  g.strokeStyle = ink; g.lineWidth = fs * 0.17; g.lineJoin = "round";
  g.strokeText("Paxiul", tx, cy);
  g.fillStyle = fill;
  g.fillText("Paxiul", tx, cy);
}

async function main() {
  await init();
  rtMain = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    samples: 0,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(WIDTH, HEIGHT, THREE.UnsignedIntType),
  });
  window.showFrame = showFrame;
  window.TOTAL = story.TOTAL;
}
main().catch((e) => { window.renderError = String(e && e.stack || e); console.error(e); });
