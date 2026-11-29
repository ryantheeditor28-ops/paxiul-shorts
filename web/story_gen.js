// GEN STORY MODULE - fully data-driven daily story world (scripts/director.py -> gen_data.js).
// Same engine contract as story.js: buildWorld/update/camAt/lightAt/dofAt/focusAt/flashAt/TOTAL.
// Three generic sets in one scene: WORKSHOP at x=0, STREET at x=+60, ROOM at x=-60.
// Camera + cast + palette come per-shot from DATA; the narrator is always on screen.
import * as THREE from "three";
import { LIGHTS, LOOK } from "./lib/lights.js";
import { twoTone } from "./lib/shade.js";
import { brick, cloudHD, rep } from "./lib/paint.js";
import { Actor } from "./actor.js";
import { NOINK } from "./ink.js";
import { camFromKeys, walk, lerp, smootherstep, clamp, flashAt as flashEnv } from "./motion.js";
import {
  OUTFITS, linoTex, concreteTex, plasterTex, paxiulSignTex, restaurantSignTex,
} from "./cast.js";
import { DATA } from "./gen_data.js";

export const TOTAL = DATA.total;

const mixHex = (a, b, t) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
const P = DATA.palette || { wall: "#7a5a44", floor: "#6d6d70", accent: "#3f6fb5" };

// ---------------------------------------------------------------- shot table + lookup
const SHOTS = DATA.shots;
const shotAt = (f) => SHOTS[Math.max(0, SHOTS.findIndex((s) => f < s.b))];

// ---------------------------------------------------------------- cameras
// Same vocabulary as the hand-choreographed story: creeping holds + smooth moves.
// Every kind is parameterized around the shot's focus point.
const hold = (f0, pos, look, fov, creep = 0.001, roll = 0) =>
  camFromKeys([{ f: f0, pos, look, fov, roll, creep }]);

function camFor(s) {
  const [fx, fy, fz] = s.focus;
  const a = s.a, b = s.b;
  const K = s.kind;
  const pt = (dx, dy, dz, ly = fy) => ({ pos: [fx + dx, dy, fz + dz], look: [fx, ly, fz] });
  if (K === "holdWide") { const c = pt(1.9 + (s.a % 5) * 0.06, 1.62, 3.9); return hold(a, c.pos, c.look, 44, 0.0006); }
  if (K === "holdMed") { const c = pt(1.15, 1.5, 2.7); return hold(a, c.pos, c.look, 40, 0.0007); }
  if (K === "holdCU") { const c = pt(0.85, fy + 0.12, 2.35); return hold(a, c.pos, c.look, 36, 0.0009); }
  if (K === "lowCU") { const c = pt(0.75, fy - 0.35, 2.1); return hold(a, c.pos, c.look, 37, 0.0009, -1.4); }
  if (K === "twoShot") { const c = pt(1.7, 1.55, 3.1); return hold(a, c.pos, c.look, 44, 0.0006); }
  if (K === "pushIn") {
    return (f) => {
      const t = smootherstep(clamp((f - a) / Math.max(24, b - a - 10), 0, 1));
      return { pos: { x: lerp(fx + 2.0, fx + 1.15, t), y: lerp(1.65, 1.5, t), z: lerp(fz + 3.1, fz + 2.1, t) }, look: { x: fx, y: fy, z: fz }, fov: 41, roll: 0 };
    };
  }
  if (K === "pullOut") {
    return (f) => {
      const t = smootherstep(clamp((f - a) / Math.max(24, b - a - 10), 0, 1));
      return { pos: { x: lerp(fx + 1.0, fx + 2.2, t), y: lerp(1.45, 1.85, t), z: lerp(fz + 1.9, fz + 3.6, t) }, look: { x: fx, y: fy, z: fz }, fov: 42, roll: 0 };
    };
  }
  if (K === "drift") {
    const dir = (s.a % 7) < 3 ? 1 : -1;
    return (f) => {
      const t = smootherstep(clamp((f - a) / Math.max(30, b - a), 0, 1));
      return {
        pos: { x: lerp(fx + 1.2 * dir, fx + 2.15 * dir, t), y: 1.55, z: lerp(fz + 2.8, fz + 3.15, t) },
        look: { x: lerp(fx, fx + 0.35 * dir, t), y: fy, z: fz }, fov: 40, roll: 0,
      };
    };
  }
  if (K === "descend") {
    return (f) => {
      const t = smootherstep(clamp((f - a) / Math.max(26, b - a - 10), 0, 1));
      return { pos: { x: lerp(fx + 2.4, fx + 1.9, t), y: lerp(3.9, 2.7, t), z: lerp(fz + 5.2, fz + 3.9, t) }, look: { x: fx, y: 1.3, z: fz }, fov: 46, roll: 0 };
    };
  }
  // overhead
  return (f) => {
    const t = smootherstep(clamp((f - a) / Math.max(30, b - a), 0, 1));
    return { pos: { x: fx + 0.45, y: lerp(3.5, 3.05, t), z: fz + 1.9 }, look: { x: fx, y: 0.7, z: fz }, fov: 44, roll: 0 };
  };
}

const CAMS = {};
for (const s of SHOTS) CAMS[s.id] = camFor(s);
export function camAt(f) { return CAMS[shotAt(f).id](f); }

export const dofAt = (f) => {
  const s = shotAt(f);
  return { focus: 3, strength: s.dof[0], maxCoc: s.dof[1] };
};
export function focusAt(f) {
  const s = shotAt(f), c = camAt(f), p = s.focus;
  return Math.hypot(c.pos.x - p[0], c.pos.y - p[1], c.pos.z - p[2]);
}
export function lightAt(f) {
  let preset = "day";
  for (const l of DATA.light) if (f >= l.from) preset = l.preset;
  return preset;
}
export function flashAt(f) { return DATA.flash ? flashEnv(f, DATA.flash) : 0; }

// ---------------------------------------------------------------- world helpers (as story.js)
function skyDome(scene, preset) {
  const geo = new THREE.SphereGeometry(600, 32, 15);
  const col = new THREE.Color();
  const cols = LOOK[preset].sky.c.map((c) => new THREE.Color(c));
  const els = LOOK[preset].sky.e;
  const colors = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 600;
    const el = (Math.asin(Math.max(-0.05, y)) * 180) / Math.PI;
    let k = 0;
    while (k < els.length - 1 && el > els[k + 1]) k++;
    const t = els[k + 1] !== undefined ? Math.min(1, Math.max(0, (el - els[k]) / (els[k + 1] - els[k]))) : 1;
    col.copy(cols[k]).lerp(cols[Math.min(k + 1, cols.length - 1)], t);
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
  dome.layers.set(NOINK);
  scene.add(dome);
}

function applyLight(scene, preset) {
  const L = LIGHTS[preset];
  const sun = new THREE.DirectionalLight(new THREE.Color(L.sunCol), L.sunI);
  const az = (L.az * Math.PI) / 180, el = (L.el * Math.PI) / 180;
  sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -80; c.right = 80; c.top = 80; c.bottom = -80; c.near = 20; c.far = 300;
  sun.shadow.bias = L.bias; sun.shadow.normalBias = L.normalBias;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(new THREE.Color(L.sky), new THREE.Color(L.ground), L.hemiI));
  scene.fog = new THREE.Fog(new THREE.Color(L.fog), L.fogNear, L.fogFar);
}

function clouds(scene, preset) {
  for (let i = 0; i < 5; i++) {
    const t = cloudHD(i * 13 + 7);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 30),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    m.layers.set(NOINK);
    const a = i * 1.7;
    m.position.set(Math.cos(a) * 180, 60 + (i % 3) * 16, Math.sin(a) * 180);
    m.lookAt(0, 30, 0);
    scene.add(m);
  }
}

const lam = (opts) => twoTone(new THREE.MeshLambertMaterial(opts));
const box = (w, h, d, mat) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};

let blobTex = null;
function blob(scene, x, z, s = 1) {
  if (!blobTex) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const g = cv.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, "rgba(20,16,24,0.5)"); gr.addColorStop(1, "rgba(20,16,24,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    blobTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * s, 1.1 * s).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.position.set(x, 0.012, z);
  m.layers.set(NOINK);
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- generic sets
function workbench(scene, x, z) {
  const g = new THREE.Group();
  const top = box(2.0, 0.09, 0.85, lam({ color: mixHex("#8a6a44", P.accent, 0.12) }));
  top.position.y = 0.95;
  const legM = lam({ color: "#4a4038" });
  for (const [lx, lz] of [[-0.9, -0.32], [0.9, -0.32], [-0.9, 0.32], [0.9, 0.32]]) {
    const leg = box(0.09, 0.9, 0.09, legM);
    leg.position.set(lx, 0.45, lz);
    g.add(leg);
  }
  g.add(top);
  g.position.set(x, 0, z);
  scene.add(g);
  blob(scene, x, z + 0.1, 1.5);
  return g;
}

function crate(scene, x, z, s = 1, col = "#8a6a3a") {
  const m = box(0.62 * s, 0.62 * s, 0.62 * s, lam({ color: col }));
  m.position.set(x, 0.31 * s, z);
  scene.add(m);
  blob(scene, x, z, 0.9 * s);
  return m;
}

function lamppost(scene, x, z) {
  const g = new THREE.Group();
  const pole = box(0.09, 3.4, 0.09, lam({ color: "#3a4048" }));
  pole.position.y = 1.7;
  const arm = box(0.7, 0.07, 0.07, lam({ color: "#3a4048" }));
  arm.position.set(0.3, 3.35, 0);
  const head = box(0.3, 0.12, 0.2, lam({ color: "#22303a" }));
  head.position.set(0.6, 3.28, 0);
  g.add(pole, arm, head);
  g.position.set(x, 0, z);
  scene.add(g);
  blob(scene, x, z, 0.8);
  return g;
}

function workshop(scene) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2),
    lam({ map: rep(concreteTex(), 6, 6) }));
  floor.receiveShadow = true;
  // palette-tinted walls: each day's story gets its own hue (map x color multiplies)
  const brickM = lam({ map: rep(brick(), 4, 2), color: mixHex("#ffffff", P.wall, 0.45) });
  const plasterM = lam({ map: rep(plasterTex(), 3, 2), color: mixHex("#ffffff", P.wall, 0.3) });
  const back = box(17, 4.6, 0.3, brickM); back.position.set(0, 2.3, -6.4);
  const left = box(0.3, 4.6, 14, plasterM); left.position.set(-8.4, 2.3, 0.7);
  g.add(floor, back, left);
  scene.add(g);
  workbench(scene, 3.2, -3.85);
  crate(scene, 1.6, -4.6, 1.0, mixHex("#8a6a3a", P.accent, 0.25));
  crate(scene, -1.4, -4.2, 0.8);
  return g;
}

function street(scene) {
  const g = new THREE.Group();
  const body = box(11, 5, 7, lam({ map: rep(plasterTex(), 3, 2), color: mixHex("#ffffff", P.wall, 0.5) }));
  body.position.set(0, 2.5, 0);
  const parapet = box(11.4, 0.35, 7.4, lam({ color: mixHex("#9a7a54", P.wall, 0.4) }));
  parapet.position.y = 5.15;
  const door = box(1.15, 2.5, 0.08, lam({ color: "#3a2c22" }));
  door.position.set(-1.8, 1.25, 3.52);
  const win = box(2.6, 1.5, 0.06, lam({ color: "#1c2830" }));
  win.position.set(1.6, 1.55, 3.52);
  const win2 = box(1.6, 1.5, 0.06, lam({ color: "#1c2830" }));
  win2.position.set(4.4, 1.55, 3.52);
  // unnamed business -> the mark: PAXIUL sign (brand watermark rule)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), lam({ map: paxiulSignTex() }));
  sign.position.set(-1.6, 3.6, 3.55);
  g.add(body, parapet, door, win, win2, sign);
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(18, 7).rotateX(-Math.PI / 2),
    lam({ map: rep(concreteTex(), 3, 2) }));
  walk.position.set(0, 0.01, 5.6);
  walk.receiveShadow = true;
  g.add(walk);
  g.position.set(60, 0, -7);   // facade close enough that the door/sign anchor the shots
  scene.add(g);
  workbench(scene, 55.4, -1.6);   // crates by the wall read as street clutter
  lamppost(scene, 65.2, -1.0);
  return g;
}

function room(scene) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 10).rotateX(-Math.PI / 2),
    lam({ map: rep(linoTex(), 3, 3) }));
  floor.position.y = 0.005;
  floor.receiveShadow = true;
  const wallM = lam({ map: rep(plasterTex(), 3, 2) });
  const back = box(13, 4.2, 0.25, wallM); back.position.set(0, 2.1, -5.1);
  const left = box(0.25, 4.2, 10, wallM); left.position.set(-6.5, 2.1, 0);
  const trim = box(13, 0.18, 0.06, lam({ color: mixHex("#7a5a3e", P.accent, 0.15) })); trim.position.set(0, 0.55, -4.95);
  g.add(floor, back, left, trim);
  const table = new THREE.Group();
  const top = box(1.7, 0.07, 1.0, lam({ color: mixHex("#9a7a50", P.accent, 0.1) })); top.position.y = 0.78;
  table.add(top);
  for (const [lx, lz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) {
    const leg = box(0.08, 0.75, 0.08, lam({ color: "#4a4038" }));
    leg.position.set(lx, 0.375, lz);
    table.add(leg);
  }
  table.position.set(-56.6, 0, -1.9);
  g.add(table);
  g.position.set(-60, 0, 0);
  scene.add(g);
  crate(scene, -63.4, -3.6, 0.9, mixHex("#8a6a3a", P.accent, 0.2));
  return g;
}

// ---------------------------------------------------------------- build + cast
const ALL = [];
const CAST = {};
const OUTFIT_POOL = {
  ...OUTFITS,
  stranger: { jacket: "#4a5a6a", pants: "#3a4048", boots: "#2e2e33", hat: "cap", cap: "#7a6a3a", skin: "#ffffff", seed: 29 },
};

export function buildWorld(scene) {
  skyDome(scene, "day");
  applyLight(scene, "day");
  clouds(scene, "day");
  workshop(scene);
  street(scene);
  room(scene);

  const roster = ["narrator", "stranger", ...new Set([...(DATA.extras || []), "gus", "mara", "cow1"])];
  let k = 0;
  for (const who of roster) {
    const outfit = OUTFIT_POOL[who] || OUTFIT_POOL.stranger;
    const a = new Actor(outfit, { seed: 3 + k * 7, h: who === "kid" ? 1.5 : 2.05 });
    a.at(0, 0, -2.9);
    scene.add(a.root);
    CAST[who] = a;
    ALL.push(a);
    k++;
  }
  return { actors: ALL };
}

// ---------------------------------------------------------------- posing
const vis = (a, v) => { a.root.visible = v; };
function place(a, x, z, facing) {
  a.root.position.x = x;
  a.root.position.z = z;
  a.facing = facing;
  a.side = false;
}

/** generic talking/idle gesture: never frozen, always alive */
function gesture(f, who, seed, mode) {
  if (mode === "march") return {};
  if (who === "narrator") {
    const beat = smootherstep(clamp((f % 96) / 22, 0, 1)) * (1 - smootherstep(clamp(((f % 96) - 30) / 26, 0, 1)));
    return {
      tilt: Math.sin(f * 0.11 + seed * 5) * 2.2 + beat * 2.6,
      headTilt: Math.sin(f * 0.07 + seed * 9) * 3.2,
      look: Math.sin(f * 0.045 + seed * 3) * 0.4,
    };
  }
  return {
    tilt: Math.sin(f * 0.06 + seed * 7) * 1.6,
    headTilt: Math.sin(f * 0.05 + seed * 11) * 2.2,
    look: Math.sin(f * 0.03 + seed * 5) * 0.3,
  };
}

export function update(f, ctx) {
  for (const a of ALL) vis(a, false);
  const s = shotAt(f);
  const nx = s.narrator.x, nz = s.narrator.z;
  for (const m of s.cast) {
    const a = CAST[m.who] || CAST.stranger;
    if (!a) continue;
    vis(a, true);
    place(a, m.x, nz + (m.who === "narrator" ? 0 : 0.55), m.facing);
    const seed = (a.seed || 3) % 17;
    a.update(f, { mode: m.mode || "stand", ...gesture(f, m.who, seed, m.mode) });
  }
}
