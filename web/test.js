// CAST TEST SHEET — validates every character, outfit and expression before the story is
// built. Framing is portrait-native (9:16): every cast member fits the frame with margin.
// Render with: node render.mjs stills/cast "0,1,2,3,4" --story cast
//   f0 main trio + kid (full outfits, facing flips)   f1 break-room coworkers row
//   f2 narrator expression grid (2x2)                 f3 Gus + Mara two-shot
//   f4 stroll poses + kid
import * as THREE from "three";
import { LIGHTS } from "./lib/lights.js";
import { twoTone } from "./lib/shade.js";
import { Actor } from "./actor.js";
import { concreteTex, OUTFITS } from "./cast.js";

export const TOTAL = 5;
export const lightAt = () => "day";
export const flashAt = () => 0;

// 9:16 framing math: visible half-width = d * tan(fov/2) * 0.5625 (portrait aspect).
// Cards are 0.6 * h wide; every layout below keeps >= ~0.1 world units of side margin.
export function camAt(f) {
  if (f === 0) return { pos: { x: 0, y: 2.0, z: 9.6 }, look: { x: 0, y: 1.3, z: 0 }, fov: 44, roll: 0 };
  if (f === 1) return { pos: { x: 0, y: 1.95, z: 8.6 }, look: { x: 0, y: 1.28, z: 0 }, fov: 44, roll: 0 };
  if (f === 2) return { pos: { x: 0, y: 2.6, z: 7.4 }, look: { x: 0, y: 1.15, z: 0 }, fov: 44, roll: 0 };
  if (f === 3) return { pos: { x: 0, y: 1.55, z: 6.6 }, look: { x: 0, y: 1.35, z: 0 }, fov: 42, roll: 0 };
  return { pos: { x: 0, y: 1.5, z: 7.2 }, look: { x: 0, y: 1.32, z: 0 }, fov: 42, roll: 0 };
}
export const dofAt = () => ({ focus: 7, strength: 0.25, maxCoc: 8 });
export const focusAt = (f) => [9.7, 8.7, 5.8, 6.6, 7.2][f] ?? 7;

let A = {};
const ALL = []; // every actor: per-frame visibility + billboarding

export function buildWorld(scene) {
  const L = LIGHTS.day;
  const sun = new THREE.DirectionalLight(new THREE.Color(L.sunCol), L.sunI);
  sun.position.set(30, 50, -20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera;
  c.left = -12; c.right = 12; c.top = 12; c.bottom = -12; c.near = 20; c.far = 150;
  sun.shadow.bias = L.bias; sun.shadow.normalBias = L.normalBias;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(new THREE.Color(L.sky), new THREE.Color(L.ground), L.hemiI));
  scene.fog = new THREE.Fog(new THREE.Color(L.fog), 60, 400);
  scene.background = new THREE.Color("#dcecff");

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(60, 40).rotateX(-Math.PI / 2),
    twoTone(new THREE.MeshLambertMaterial({ map: (() => { const t = concreteTex(); t.repeat.set(6, 6); return t; })() })),
  );
  floor.receiveShadow = true;
  scene.add(floor);

  A = {
    narrator: new Actor(OUTFITS.narrator, { h: 2.05, seed: 3 }),
    gus: new Actor(OUTFITS.gus, { h: 2.0, seed: 7 }),
    mara: new Actor(OUTFITS.mara, { h: 2.05, seed: 11 }),
    cow1: new Actor(OUTFITS.cow1, { h: 2.05, seed: 13 }),
    cow2: new Actor(OUTFITS.cow2, { h: 1.98, seed: 17 }),
    cow3: new Actor(OUTFITS.cow3, { h: 2.05, seed: 19 }),
    kid: new Actor(OUTFITS.kid, { h: 1.45, seed: 23 }),
  };
  const g = new THREE.Group();
  for (const k in A) { g.add(A[k].root); ALL.push(A[k]); }
  scene.add(g);
  // expression clones of the narrator for the grid frame
  A.expr = {};
  for (const e of ["neutral", "grin", "shock", "stern"]) {
    A.expr[e] = new Actor(OUTFITS.narrator, { h: 1.9, seed: 31 + e.length });
    g.add(A.expr[e].root);
    ALL.push(A.expr[e]);
  }
  return { A, actors: ALL };
}

// layouts: slight z staggers keep coplanar cards from z-fighting where x ranges touch.
const TRIO = [
  ["narrator", -1.15, -0.1], ["gus", 0.0, -0.35], ["mara", 1.15, -0.1],
];
const COWS = [
  ["cow1", -1.0, -0.1], ["cow2", 0.0, 0.3], ["cow3", 1.0, -0.1],
];

function place(a, f, x, z, facing, pose) {
  a.root.visible = true;
  a.at(x, 0, z);
  a.facing = facing;
  a.update(f, pose);
}

export function update(f, ctx) {
  for (const a of ALL) a.root.visible = false; // hide everyone, then place this frame's cast
  if (f === 0) {
    // main trio + kid; narrator and kid flipped to check the mirrored card
    for (const [k, x, z] of TRIO) {
      place(A[k], f, x, z, k === "narrator" ? -1 : 1,
        { mode: "stand", expr: k === "gus" ? "smile" : k === "mara" ? "dazed" : "neutral" });
    }
    place(A.kid, f, 0, 1.5, -1, { mode: "stand", expr: "grin" });
  } else if (f === 1) {
    // break-room coworkers; cow2 front-center, flipped, whistling (extra expression check)
    for (const [k, x, z] of COWS) {
      const expr = k === "cow1" ? "grin" : k === "cow2" ? "whistle" : "neutral";
      place(A[k], f, x, z, k === "cow2" ? -1 : 1, { mode: "stand", expr });
    }
  } else if (f === 2) {
    // narrator expression grid: back row peeks beside/above the front row (group photo)
    place(A.expr.neutral, f, -1.35, -2.2, 1, { mode: "stand", expr: "neutral" });
    place(A.expr.stern, f, 1.35, -2.2, 1, { mode: "stand", expr: "stern" });
    place(A.expr.grin, f, -0.55, 1.6, 1, { mode: "stand", expr: "grin" });
    place(A.expr.shock, f, 0.55, 1.35, 1, { mode: "stand", expr: "shock" });
  } else if (f === 3) {
    // Gus + night worker two-shot, facing each other
    place(A.gus, f, -0.7, 0, 1, { mode: "stand", expr: "laugh" });
    place(A.mara, f, 0.7, 0, -1, { mode: "stand", expr: "relief" });
  } else {
    // stroll poses passing each other, kid watching from the front
    place(A.narrator, f, -0.85, 0, 1, { mode: "stroll", phase: 0.25 });
    place(A.mara, f, 0.85, 0, -1, { mode: "stroll", phase: 0.7 });
    place(A.kid, f, 0, 1.4, -1, { mode: "stand", expr: "grin" });
  }
}
