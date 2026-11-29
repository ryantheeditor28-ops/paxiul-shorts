// STORY MODULE v2 — "The $75 Vending Machine" (r/AmazingStories, u/Specialbrew1987).
// 60 shots over 4,420 frames (2:27), 9:16 portrait — ONE SHOT PER NARRATOR CLAUSE
// (clause boundaries from work/clauses.json, word-accurate via whisper timestamps).
// Three sets in one scene: GARAGE at origin, RESTAURANT EXT at x≈+60, BREAK ROOM at x≈-60.
// Branding: every unnamed business/thing wears the mark (PAXIUL RESTAURANT sign, PAXIUL
// machine band, PAXIUL CHIPS in the glass) + the steady lower-middle watermark (main.js).
import * as THREE from "three";
import { LIGHTS, LOOK } from "./lib/lights.js";
import { twoTone } from "./lib/shade.js";
import { brick, cloudHD, rep } from "./lib/paint.js";
import { Actor } from "./actor.js";
import { NOINK } from "./ink.js";
import {
  camFromKeys, walk, kick, lerp, smootherstep, clamp, easeIn, flashAt as flashEnv,
} from "./motion.js";
import {
  OUTFITS, vendingTex, vendingSideTex, noteTex, scribbleNoteTex,
  linoTex, concreteTex, plasterTex, paxiulSignTex, restaurantSignTex,
} from "./cast.js";

export const TOTAL = 4420;

// ---------------------------------------------------------------- shot table
// One shot per clause (60). [a, b) frames, set g/e/b, focus point, [dofStrength, maxCoc].
const SHOTS = [
  { id: "N01", a: 0,     b: 46,   set: "g", focus: [0.48, 0.30, -2.45], dof: [0.75, 12] },
  { id: "N02", a: 46,    b: 96,   set: "g", focus: [0.20, 1.15, -2.90], dof: [0.55, 10] },
  { id: "N03", a: 96,    b: 194,  set: "g", focus: [0.05, 1.15, -2.90], dof: [0.55, 10] },
  { id: "N04", a: 194,   b: 214,  set: "e", focus: [58.2, 2.50, -4.00], dof: [0.50, 9] },
  { id: "N05", a: 214,   b: 276,  set: "e", focus: [57.5, 1.30, -4.00], dof: [0.50, 9] },
  { id: "N06", a: 276,   b: 348,  set: "e", focus: [62.4, 1.15, -3.00], dof: [0.50, 9] },
  { id: "N07", a: 348,   b: 383,  set: "e", focus: [63.25, 0.60, -2.90], dof: [0.80, 13] },
  { id: "N08", a: 383,   b: 419,  set: "e", focus: [63.30, 0.95, -3.00], dof: [0.75, 12] },
  { id: "N09", a: 419,   b: 486,  set: "e", focus: [63.40, 1.10, -3.20], dof: [0.70, 11] },
  { id: "N10", a: 486,   b: 530,  set: "e", focus: [63.00, 1.25, -3.00], dof: [0.55, 10] },
  { id: "N11", a: 530,   b: 569,  set: "e", focus: [63.36, 0.95, -3.05], dof: [0.80, 13] },
  { id: "N12", a: 569,   b: 655,  set: "e", focus: [62.50, 1.50, -2.30], dof: [0.65, 11] },
  { id: "N13", a: 655,   b: 752,  set: "e", focus: [62.0, 1.20, -3.20], dof: [0.60, 10] },
  { id: "N14", a: 752,   b: 819,  set: "g", focus: [0.80, 1.30, -2.80], dof: [0.60, 10] },
  { id: "N15", a: 819,   b: 895,  set: "g", focus: [0.25, 0.95, -2.90], dof: [0.70, 11] },
  { id: "N16", a: 895,   b: 925,  set: "g", focus: [0.20, 0.90, -2.90], dof: [0.75, 12] },
  { id: "N17", a: 925,   b: 953,  set: "g", focus: [0.18, 0.92, -2.90], dof: [0.80, 13] },
  { id: "N18", a: 953,   b: 1028, set: "g", focus: [0.25, 0.95, -2.90], dof: [0.70, 11] },
  { id: "N19", a: 1028,  b: 1105, set: "g", focus: [0.20, 0.78, -2.80], dof: [0.80, 13] },
  { id: "N20", a: 1105,  b: 1157, set: "g", focus: [0.26, 0.25, -2.48], dof: [0.75, 12] },
  { id: "N21", a: 1157,  b: 1182, set: "g", focus: [0.30, 0.28, -2.48], dof: [0.70, 11] },
  { id: "N22", a: 1182,  b: 1215, set: "g", focus: [0.16, 0.80, -2.80], dof: [0.80, 13] },
  { id: "N23", a: 1215,  b: 1334, set: "g", focus: [0.20, 1.00, -2.90], dof: [0.55, 10] },
  { id: "N24", a: 1334,  b: 1381, set: "g", focus: [2.68, 1.30, -2.80], dof: [0.70, 11] },
  { id: "N25", a: 1381,  b: 1479, set: "g", focus: [3.20, 1.00, -3.85], dof: [0.55, 10] },
  { id: "N26", a: 1479,  b: 1512, set: "g", focus: [2.85, 1.28, -3.20], dof: [0.75, 12] },
  { id: "N27", a: 1512,  b: 1550, set: "g", focus: [3.10, 1.10, -3.60], dof: [0.60, 10] },
  { id: "N28", a: 1550,  b: 1608, set: "g", focus: [3.18, 1.00, -3.85], dof: [0.80, 13] },
  { id: "N29", a: 1608,  b: 1668, set: "g", focus: [3.22, 1.00, -3.85], dof: [0.80, 13] },
  { id: "N30", a: 1668,  b: 1703, set: "g", focus: [2.80, 1.45, -3.00], dof: [0.65, 11] },
  { id: "N31", a: 1703,  b: 1781, set: "g", focus: [2.82, 1.42, -3.00], dof: [0.65, 11] },
  { id: "N32", a: 1781,  b: 1893, set: "g", focus: [0, 1.35, -1.60], dof: [0.35, 7] },
  { id: "N33", a: 1893,  b: 2019, set: "g", focus: [0, 1.30, -1.60], dof: [0.35, 7] },
  { id: "N34", a: 2019,  b: 2117, set: "g", focus: [0, 1.32, -1.60], dof: [0.35, 7] },
  { id: "N35", a: 2117,  b: 2181, set: "g", focus: [0.30, 0.70, -1.90], dof: [0.50, 10] },
  { id: "N36", a: 2181,  b: 2330, set: "g", focus: [0.55, 0.95, -1.50], dof: [0.60, 10] },
  { id: "N37", a: 2344,  b: 2431, set: "b", focus: [-60.0, 1.20, -3.90], dof: [0.50, 9] },
  { id: "N38", a: 2431,  b: 2577, set: "b", focus: [-59.8, 1.20, -3.90], dof: [0.55, 10] },
  { id: "N39", a: 2577,  b: 2635, set: "b", focus: [-59.9, 1.20, -3.90], dof: [0.55, 10] },
  { id: "N40", a: 2635,  b: 2827, set: "b", focus: [-60.0, 1.20, -4.00], dof: [0.50, 9] },
  { id: "N41", a: 2841,  b: 2883, set: "g", focus: [0.60, 1.25, -2.20], dof: [0.60, 10] },
  { id: "N42", a: 2883,  b: 2948, set: "e", focus: [58.7, 1.25, -4.30], dof: [0.55, 10] },
  { id: "N43", a: 2948,  b: 3023, set: "e", focus: [58.4, 1.15, -2.60], dof: [0.50, 9] },
  { id: "N44", a: 3023,  b: 3089, set: "b", focus: [-60.1, 1.10, -4.00], dof: [0.60, 10] },
  { id: "N45", a: 3089,  b: 3167, set: "b", focus: [-60.1, 0.75, -3.85], dof: [0.80, 13] },
  { id: "N46", a: 3167,  b: 3290, set: "b", focus: [-60.0, 1.15, -4.20], dof: [0.60, 10] },
  { id: "N47", a: 3290,  b: 3417, set: "g", focus: [0.30, 1.10, -2.70], dof: [0.55, 10] },
  { id: "N48", a: 3417,  b: 3488, set: "g", focus: [-0.53, 0.24, -2.38], dof: [0.65, 11] },
  { id: "N49", a: 3488,  b: 3551, set: "g", focus: [-0.08, 0.22, -2.50], dof: [0.70, 11] },
  { id: "N50", a: 3551,  b: 3692, set: "g", focus: [0.50, 1.50, -2.30], dof: [0.60, 10] },
  { id: "N51", a: 3692,  b: 3752, set: "g", focus: [2.88, 1.12, -3.30], dof: [0.75, 12] },
  { id: "N52", a: 3752,  b: 3802, set: "g", focus: [3.20, 1.00, -3.85], dof: [0.55, 10] },
  { id: "N53", a: 3802,  b: 3856, set: "g", focus: [3.20, 1.00, -3.85], dof: [0.55, 10] },
  { id: "N54", a: 3856,  b: 3960, set: "e", focus: [57.7, 1.30, -2.70], dof: [0.55, 10] },
  { id: "N55", a: 3960,  b: 4037, set: "e", focus: [58.15, 1.42, -2.60], dof: [0.65, 11] },
  { id: "N56", a: 4037,  b: 4121, set: "e", focus: [58.10, 1.60, -2.70], dof: [0.60, 10] },
  { id: "N57", a: 4121,  b: 4199, set: "g", focus: [0.15, 1.15, -2.90], dof: [0.50, 10] },
  { id: "N58", a: 4199,  b: 4239, set: "g", focus: [0.10, 1.00, -2.90], dof: [0.70, 11] },
  { id: "N59", a: 4239,  b: 4271, set: "g", focus: [0.95, 1.30, -2.70], dof: [0.60, 10] },
  { id: "N60", a: 4271,  b: 4420, set: "g", focus: [0.15, 1.15, -2.90], dof: [0.50, 10] },
];
const shotAt = (f) => SHOTS[Math.max(0, SHOTS.findIndex((s) => f < s.b))];

// ---------------------------------------------------------------- cameras
// Holds use camFromKeys creep; moves use small explicit lerps. Cuts at every shot boundary.
const hold = (f0, pos, look, fov, creep = 0.001, roll = 0) =>
  camFromKeys([{ f: f0, pos, look, fov, roll, creep }]);

const CAMS = {
  // ---- hook (garage, present day)
  N01: hold(0, [1.15, 0.66, -1.05], [0.48, 0.34, -2.45], 34, 0.0009),          // CU $75 tag
  N02: hold(46, [2.9, 1.78, 3.3], [0.3, 1.15, -3.0], 41, 0.0007),              // machine + narrator
  N03: (f) => {                                                                // push on machine
    const t = smootherstep(clamp((f - 96) / 70, 0, 1));
    return { pos: { x: lerp(2.2, 1.5, t), y: lerp(1.6, 1.5, t), z: lerp(2.4, 1.4, t) }, look: { x: 0.1, y: 1.2, z: -3.0 }, fov: 41, roll: 0 };
  },
  // ---- restaurant (the buy)
  N04: (f) => {                                                                // high wide descend
    const t = smootherstep(clamp((f - 194) / 26, 0, 1));
    return { pos: { x: lerp(51.5, 53.5, t), y: lerp(4.2, 3.1, t), z: lerp(10.5, 7.5, t) }, look: { x: 57.5, y: 2.4, z: -4.0 }, fov: 46, roll: 0 };
  },
  N05: (f) => {                                                                // wide, narrator walks in
    const t = smootherstep(clamp((f - 224) / 52, 0, 1));
    return { pos: { x: lerp(53.6, 55.0, t), y: 2.35, z: 5.4 }, look: { x: lerp(54.6, 56.0, t), y: 1.3, z: -4 }, fov: 46, roll: 0 };
  },
  // (narrator path kept inside the pan: x 54.2 -> 56.0)
  N06: hold(276, [59.0, 1.55, 3.0], [62.3, 1.15, -3.0], 44, 0.0006),           // owner two-shot
  N07: hold(348, [62.35, 0.6, -1.6], [63.15, 0.5, -3.1], 36, 0.0008),          // rust macro: front edge + side
  N08: hold(383, [62.6, 1.02, -0.9], [63.3, 0.95, -3.05], 37, 0.0008),         // button pad CU
  N09: hold(419, [63.15, 1.15, 0.6], [63.4, 1.1, -3.2], 42, 0.0009, -1.5),     // low-angle hum CU
  N10: hold(486, [61.7, 1.5, 1.2], [63.0, 1.25, -3.0], 40, 0.0007),            // inspecting
  N11: hold(530, [62.0, 1.0, -0.4], [63.45, 0.9, -3.1], 34, 0.0008),           // coin slot CU
  N12: (f) => {                                                                // face CU, resolute
    const t = smootherstep(clamp((f - 569) / 60, 0, 1));
    return { pos: { x: lerp(61.55, 61.8, t), y: 1.5, z: lerp(0.3, 0.7, t) }, look: { x: 62.45, y: 1.5, z: -2.3 }, fov: 36, roll: 0 };
  },
  N13: (f) => {                                                                // tracking the push
    const mx = machXAt(f);
    return { pos: { x: mx + 0.35, y: 1.5, z: 4.0 }, look: { x: mx, y: 1.2, z: -3.2 }, fov: 42, roll: 1.2 };
  },
  // ---- garage: scrubbing + the fight
  N14: (f) => {                                                                // scrub arc
    const t = smootherstep(clamp((f - 752) / 67, 0, 1));
    return { pos: { x: lerp(2.35, 1.9, t), y: lerp(1.75, 1.6, t), z: lerp(0.3, 0.9, t) }, look: { x: 0.8, y: 1.3, z: -2.8 }, fov: 40, roll: 0 };
  },
  N15: hold(819, [1.1, 1.12, -0.15], [0.25, 0.95, -2.9], 40, 0.0007),          // compartment tug
  N16: hold(895, [0.9, 1.0, -0.5], [0.2, 0.9, -2.9], 36, 0.0009),              // wiggle CU
  N17: hold(925, [0.75, 0.98, -0.9], [0.18, 0.92, -2.9], 33, 0.0009),          // tap CU
  N18: hold(953, [1.0, 1.1, -0.3], [0.25, 0.95, -2.9], 38, 0.0007),            // screwdriver lunge
  N19: hold(1028, [0.62, 0.95, -0.6], [0.2, 0.8, -2.8], 34, 0.0009),           // something slides out
  N20: hold(1105, [0.8, 0.62, -1.35], [0.26, 0.28, -2.5], 36, 0.0007),         // falls + lands
  N21: hold(1157, [1.35, 0.78, -1.1], [0.3, 0.3, -2.5], 40, 0.0008),           // first one
  N22: hold(1182, [1.1, 1.05, -0.3], [0.3, 0.85, -2.8], 38, 0.0009),           // then dozens
  N23: (f) => {                                                                // hundreds: pour + pull back
    const t = smootherstep(clamp((f - 1215) / 80, 0, 1));
    return { pos: { x: lerp(0.9, 1.75, t), y: lerp(1.15, 1.5, t), z: lerp(-0.6, 0.6, t) }, look: { x: 0.1, y: 1.0, z: -2.9 }, fov: 44, roll: 0 };
  },
  // ---- garage: reading the notes
  N24: hold(1334, [2.3, 1.52, -1.6], [2.68, 1.3, -2.8], 36, 0.0008),           // folded tight CU
  N25: (f) => {                                                                // overhead bench drift
    const t = smootherstep(clamp((f - 1381) / 80, 0, 1));
    return { pos: { x: lerp(3.0, 3.35, t), y: lerp(2.55, 2.25, t), z: lerp(-2.5, -3.1, t) }, look: { x: 3.2, y: 1.0, z: -3.85 }, fov: 40, roll: 0 };
  },
  N26: hold(1479, [2.42, 1.6, -2.15], [2.85, 1.28, -3.2], 33, 0.0009),         // not receipts CU
  N27: (f) => {                                                                // glide across the spread
    const t = clamp((f - 1512) / 38, 0, 1);
    return { pos: { x: lerp(2.25, 3.7, t), y: 1.6, z: lerp(-2.1, -2.35, t) }, look: { x: lerp(2.7, 3.4, t), y: 1.1, z: lerp(-3.4, -3.7, t) }, fov: 40, roll: 0 };
  },
  N28: hold(1550, [2.9, 1.8, -3.15], [3.18, 1.02, -3.85], 34, 0.0008),         // dated CU
  N29: hold(1608, [2.95, 1.7, -3.25], [3.22, 1.02, -3.85], 32, 0.0008),        // oldest CU
  N30: hold(1668, [2.15, 1.62, -0.9], [2.8, 1.45, -3.0], 42, 0.0009),          // jokes
  N31: hold(1703, [2.5, 1.58, -1.2], [2.82, 1.42, -3.0], 40, 0.0009),          // terrible Tuesdays
  N32: hold(1781, [0, 1.35, 0.4], [0, 1.35, -1.6], 40, 0.001),                 // INSERT 1
  N33: (f) => {                                                                // INSERT 2, lateral drift
    const t = smootherstep(clamp((f - 1893) / 115, 0, 1));
    return { pos: { x: lerp(0.55, -0.25, t), y: 1.32, z: 0.4 }, look: { x: 0, y: 1.3, z: -1.6 }, fov: 40, roll: 0 };
  },
  N34: hold(2019, [0, 1.32, 0.4], [0, 1.32, -1.6], 40, 0.001),                 // INSERT 3
  N35: (f) => {                                                                // six hours: overhead drift
    const t = smootherstep(clamp((f - 2117) / 64, 0, 1));
    return { pos: { x: 0.45, y: lerp(3.5, 3.15, t), z: lerp(1.9, 1.6, t) }, look: { x: 0.25, y: 0.6, z: -2.0 }, fov: 44, roll: 0 };
  },
  N36: (f) => {                                                                // invested: dazed face among piles
    const t = smootherstep(clamp((f - 2181) / 100, 0, 1));
    return { pos: { x: lerp(0.55, 0.52, t), y: lerp(1.25, 1.05, t), z: lerp(1.6, 0.95, t) }, look: { x: 0.55, y: 0.95, z: -1.5 }, fov: 38, roll: 0 };
  },
  // ---- flashback (break room, golden)
  N37: (f) => {                                                                // flash: break room wide
    const t = smootherstep(clamp((f - 2344) / 87, 0, 1));
    return { pos: { x: lerp(-56.0, -56.6, t), y: lerp(1.95, 1.8, t), z: lerp(3.6, 2.8, t) }, look: { x: -60.2, y: 1.2, z: -3.8 }, fov: 44, roll: 0 };
  },
  N38: (f) => {                                                                // Mara tracks in + slips
    const t = smootherstep(clamp((f - 2431) / 140, 0, 1));
    return { pos: { x: lerp(-58.4, -58.9, t), y: lerp(1.65, 1.5, t), z: lerp(2.6, 1.6, t) }, look: { x: -59.7, y: 1.2, z: -3.9 }, fov: 42, roll: 0 };
  },
  N39: hold(2577, [-62.8, 1.65, 2.2], [-59.8, 1.2, -3.9], 42, 0.0009),         // coworkers join
  N40: (f) => {                                                                // tradition: years pull back
    const t = smootherstep(clamp((f - 2635) / 180, 0, 1));
    return { pos: { x: lerp(-57.9, -56.5, t), y: lerp(1.85, 2.35, t), z: lerp(1.5, 2.7, t) }, look: { x: -60, y: 1.2, z: -4 }, fov: 42, roll: 0 };
  },
  // ---- the strange part
  N41: (f) => {                                                                // flash out: narrator a-roll
    const t = smootherstep(clamp((f - 2841) / 42, 0, 1));
    return { pos: { x: lerp(1.62, 1.5, t), y: 1.55, z: lerp(0.4, 0.7, t) }, look: { x: 0.6, y: 1.25, z: -2.2 }, fov: 37, roll: 0 };
  },
  N42: (f) => {                                                                // owners change: Gus boxes up
    const t = smootherstep(clamp((f - 2883) / 65, 0, 1));
    return { pos: { x: lerp(56.7, 57.6, t), y: 1.75, z: lerp(2.1, 1.1, t) }, look: { x: 58.7, y: 1.25, z: -4.4 }, fov: 43, roll: 0 };
  },
  N43: hold(2948, [57.3, 1.6, 3.4], [58.6, 1.15, -2.6], 40, 0.0006),           // Mara moves away
  N44: (f) => {                                                                // break room wide pan
    const t = clamp((f - 3023) / 66, 0, 1);
    return { pos: { x: lerp(-58.3, -58.0, t), y: 1.55, z: lerp(1.6, 0.6, t) }, look: { x: lerp(-60.3, -60.1, t), y: 1.1, z: -4.0 }, fov: 42, roll: 0 };
  },
  N45: hold(3089, [-59.35, 1.15, 0.1], [-60.1, 0.78, -3.9], 35, 0.0008),       // never emptied CU
  N46: hold(3167, [-58.9, 1.5, 0.4], [-60, 1.15, -4.2], 40, 0.0005),           // waiting, long push
  // ---- kept me up (golden evening)
  N47: (f) => {                                                                // sit + slow orbit
    const t = smootherstep(clamp((f - 3290) / 127, 0, 1));
    return { pos: { x: lerp(2.6, 1.7, t), y: lerp(1.6, 1.55, t), z: lerp(1.6, 2.4, t) }, look: { x: 0.3, y: 1.15, z: -2.7 }, fov: 41, roll: -1.5 };
  },
  N48: (f) => {                                                                // Tuesday note drift
    const t = clamp((f - 3417) / 71, 0, 1);
    return { pos: { x: lerp(-1.15, -0.5, t), y: lerp(0.78, 0.7, t), z: lerp(-0.6, -1.1, t) }, look: { x: lerp(-0.5, -0.55, t), y: 0.24, z: lerp(-2.4, -2.35, t) }, fov: 40, roll: 0 };
  },
  N49: (f) => {                                                                // job note push
    const t = smootherstep(clamp((f - 3488) / 63, 0, 1));
    return { pos: { x: lerp(-0.15, -0.05, t), y: lerp(0.75, 0.5, t), z: lerp(-1.2, -1.8, t) }, look: { x: -0.08, y: 0.24, z: -2.5 }, fov: 36, roll: 0 };
  },
  N50: (f) => {                                                                // note held to the light
    const t = smootherstep(clamp((f - 3551) / 100, 0, 1));
    return { pos: { x: lerp(1.05, 0.8, t), y: lerp(1.15, 1.85, t), z: lerp(0.9, 0.3, t) }, look: { x: 0.5, y: lerp(1.35, 1.6, t), z: -2.3 }, fov: 38, roll: 0 };
  },
  // ---- the box
  N51: hold(3692, [2.5, 1.48, -2.5], [2.88, 1.12, -3.3], 34, 0.0008),          // pressed flat
  N52: (f) => {                                                                // cleaned box, top-down
    const t = smootherstep(clamp((f - 3752) / 50, 0, 1));
    return { pos: { x: lerp(3.0, 3.15, t), y: lerp(2.65, 2.4, t), z: lerp(-2.3, -2.75, t) }, look: { x: 3.2, y: 1.0, z: -3.85 }, fov: 40, roll: 0 };
  },
  N53: hold(3802, [3.15, 2.4, -2.75], [3.2, 1.0, -3.85], 40, 0.0008),          // rowed by year
  // ---- the handoff
  N54: (f) => {                                                                // drove them back: arc
    const t = smootherstep(clamp((f - 3856) / 104, 0, 1));
    return { pos: { x: lerp(57.4, 58.35, t), y: lerp(1.68, 1.5, t), z: lerp(1.4, 0.25, t) }, look: { x: 57.7, y: 1.3, z: -2.7 }, fov: 41, roll: 0 };
  },
  N55: (f) => {                                                                // Gus reads, recognizes
    const t = smootherstep(clamp((f - 3960) / 50, 0, 1));
    return { pos: { x: lerp(57.95, 57.8, t), y: 1.62, z: lerp(0.6, 0.2, t) }, look: { x: 58.15, y: 1.42, z: -2.6 }, fov: 35, roll: 0 };
  },
  N56: (f) => {                                                                // raising the note
    const t = smootherstep(clamp((f - 4037) / 70, 0, 1));
    return { pos: { x: lerp(57.7, 57.75, t), y: lerp(1.5, 1.9, t), z: lerp(0.6, 0.2, t) }, look: { x: 58.1, y: lerp(1.5, 1.7, t), z: -2.7 }, fov: 38, roll: 0 };
  },
  // ---- coda (golden garage)
  N57: (f) => {                                                                // still sits: pat + pull
    const t = smootherstep(clamp((f - 4145) / 54, 0, 1));
    return { pos: { x: lerp(0.95, 0.7, t), y: lerp(1.5, 1.7, t), z: lerp(-0.5, 1.2, t) }, look: { x: 0.3, y: 1.15, z: -2.9 }, fov: 42, roll: 0 };
  },
  N58: hold(4199, [0.85, 1.12, -0.9], [0.1, 1.0, -2.9], 36, 0.0008),           // doesn't work well
  N59: hold(4239, [1.95, 1.52, 0.3], [0.95, 1.32, -2.7], 38, 0.0008),          // never did: wry lean
  N60: (f) => {                                                                // final pull back + hold
    const t = smootherstep(clamp((f - 4285) / 130, 0, 1));
    return { pos: { x: lerp(0.95, 0.25, t), y: lerp(1.5, 2.15, t), z: lerp(-0.5, 2.7, t) }, look: { x: 0.3, y: 1.15, z: -2.9 }, fov: 42, roll: 0 };
  },
};

export function camAt(f) { return CAMS[shotAt(f).id](f); }
export const dofAt = (f) => {
  const s = shotAt(f);
  return { focus: 3, strength: s.dof[0], maxCoc: s.dof[1] };
};
export function focusAt(f) {
  const s = shotAt(f), c = camAt(f), p = s.focus;
  return Math.hypot(c.pos.x - p[0], c.pos.y - p[1], c.pos.z - p[2]);
}
// flashback + evening beats go golden; everything else is day
export function lightAt(f) {
  if ((f >= 2344 && f < 2841) || (f >= 3290 && f < 3692) || f >= 4121) return "golden";
  return "day";
}
export function flashAt(f) { return flashEnv(f, 2344) + flashEnv(f, 2841); }

// ---------------------------------------------------------------- world helpers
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
  // wide frustum: all three sets (x from -66 to +66) must receive shadows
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

/** contact-shadow blob under props that sit outside card logic */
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

// ---------------------------------------------------------------- props
function vendingMachine(scene, x, z) {
  const front = lam({ map: vendingTex() });
  const side = lam({ map: vendingSideTex() });
  const dark = lam({ color: "#141d26" });
  const m = box(1.05, 1.95, 0.8, [side, side, dark, dark, front, dark]);
  m.position.set(x, 0.975, z);
  scene.add(m);
  blob(scene, x, z + 0.15, 1.3);
  return m;
}

function woodenBoxMesh() {
  const g = new THREE.Group();
  const wood = lam({ color: "#7a5636" });
  const t = 0.03;
  const bottom = box(0.72, t, 0.5, wood); bottom.position.y = t / 2;
  const w1 = box(0.72, 0.3, t, wood); w1.position.set(0, 0.15, -0.25);
  const w2 = w1.clone(); w2.position.z = 0.25;
  const w3 = box(t, 0.3, 0.5, wood); w3.position.set(-0.36, 0.15, 0);
  const w4 = w3.clone(); w4.position.x = 0.36;
  g.add(bottom, w1, w2, w3, w4);
  return g;
}

function suitcaseMesh() {
  const g = new THREE.Group();
  const body = box(0.42, 0.3, 0.16, lam({ color: "#8a4a3a" }));
  body.position.y = 0.15;
  const band = box(0.44, 0.06, 0.18, lam({ color: "#5a3226" }));
  band.position.y = 0.15;
  const handle = box(0.16, 0.035, 0.035, lam({ color: "#2e2420" }));
  handle.position.set(0.1, 0.33, 0);
  g.add(body, band, handle);
  return g;
}

function bench(scene) {
  const g = new THREE.Group();
  const top = box(2.0, 0.09, 0.85, lam({ color: "#8a6a44" }));
  top.position.y = 0.95;
  const legM = lam({ color: "#4a4038" });
  for (const [lx, lz] of [[-0.9, -0.32], [0.9, -0.32], [-0.9, 0.32], [0.9, 0.32]]) {
    const leg = box(0.09, 0.9, 0.09, legM);
    leg.position.set(lx, 0.45, lz);
    g.add(leg);
  }
  g.add(top);
  g.position.set(3.2, 0, -3.85);
  scene.add(g);
  return g;
}

function restaurant(scene) {
  const g = new THREE.Group();
  const body = box(11, 5, 7, lam({ map: rep(plasterTex(), 3, 2) }));
  body.position.set(0, 2.5, 0);
  const parapet = box(11.4, 0.35, 7.4, lam({ color: "#9a7a54" }));
  parapet.position.y = 5.15;
  const door = box(1.15, 2.5, 0.08, lam({ color: "#3a2c22" }));
  door.position.set(-1.8, 1.25, 3.52);
  const win = box(2.6, 1.5, 0.06, lam({ color: "#1c2830" }));
  win.position.set(1.6, 1.55, 3.52);
  const win2 = box(1.6, 1.5, 0.06, lam({ color: "#1c2830" }));
  win2.position.set(4.4, 1.55, 3.52);
  // unnamed in the story -> the mark: PAXIUL RESTAURANT
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), lam({ map: paxiulSignTex() }));
  sign.position.set(-1.6, 3.6, 3.55);
  const closed = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.34), lam({ map: restaurantSignTex("CLOSED") }));
  closed.position.set(-1.8, 1.9, 3.58);
  g.add(body, parapet, door, win, win2, sign, closed);
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(16, 6).rotateX(-Math.PI / 2),
    lam({ map: rep(concreteTex(), 3, 2) }));
  walk.position.set(0, 0.01, 5.4);
  walk.receiveShadow = true;
  g.add(walk);
  g.position.set(60, 0, -9);
  scene.add(g);
  return g;
}

function breakRoom(scene) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 10).rotateX(-Math.PI / 2),
    lam({ map: rep(linoTex(), 3, 3) }));
  floor.position.y = 0.005;
  floor.receiveShadow = true;
  const wallM = lam({ map: rep(plasterTex(), 3, 2) });
  const back = box(13, 4.2, 0.25, wallM); back.position.set(0, 2.1, -5.1);
  const left = box(0.25, 4.2, 10, wallM); left.position.set(-6.5, 2.1, 0);
  const trim = box(13, 0.18, 0.06, lam({ color: "#7a5a3e" })); trim.position.set(0, 0.55, -4.95);
  g.add(floor, back, left, trim);
  const table = new THREE.Group();
  const top = box(1.7, 0.07, 1.0, lam({ color: "#9a7a50" })); top.position.y = 0.78;
  table.add(top);
  for (const [lx, lz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) {
    const leg = box(0.08, 0.75, 0.08, lam({ color: "#4a4038" }));
    leg.position.set(lx, 0.375, lz);
    table.add(leg);
  }
  table.position.set(3.4, 0, -1.8);
  g.add(table);
  g.position.set(-60, 0, 0);
  scene.add(g);
  return g;
}

function garage(scene) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40).rotateX(-Math.PI / 2),
    lam({ map: rep(concreteTex(), 6, 6) }));
  floor.receiveShadow = true;
  const wallM = lam({ map: rep(brick(), 4, 2) });
  const back = box(17, 4.6, 0.3, wallM); back.position.set(0, 2.3, -6.4);
  const left = box(0.3, 4.6, 14, wallM); left.position.set(-8.4, 2.3, 0.7);
  g.add(floor, back, left);
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- notes
/** big-handwriting paper for the full-frame inserts (noteTex's 28px is too small at 9:16) */
function bigNoteTex(text, seed = 1) {
  const cv = document.createElement("canvas");
  cv.width = 640; cv.height = 840;
  const g = cv.getContext("2d");
  g.fillStyle = "#f7f2e4";
  g.beginPath(); g.roundRect(14, 12, 612, 816, 10); g.fill();
  g.strokeStyle = "rgba(60,50,40,0.35)"; g.lineWidth = 3; g.stroke();
  g.strokeStyle = "rgba(120,105,80,0.25)"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(28, 420); g.lineTo(612, 420); g.stroke();
  g.beginPath(); g.moveTo(320, 24); g.lineTo(320, 816); g.stroke();
  g.fillStyle = "#2c2a33";
  g.font = "44px Segoe Print, Comic Sans MS, cursive";
  g.textAlign = "center";
  const words = text.split(" "), lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (g.measureText(test).width > 500 && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  const lh = 66;
  let y = 420 - ((lines.length - 1) * lh) / 2 + 14;
  for (const l of lines) { g.fillText(l, 320, y); y += lh; }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

class Note {
  /** billboardable paper card; tex from noteTex()/scribbleNoteTex() */
  constructor(tex, w = 0.34, h = 0.245) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, fog: false }));
    this.mesh.layers.set(NOINK);
  }
  billboard(camera) {
    const c = camera.position, p = this.mesh.position;
    this.mesh.rotation.y = Math.atan2(c.x - p.x, c.z - p.z);
  }
  at(x, y, z) { this.mesh.position.set(x, y, z); return this; }
}

/** flat papers lying on a surface (no billboard) */
function flatNote(scene, tex, x, y, z, rz = 0, w = 0.3, h = 0.215) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, fog: false }));
  m.layers.set(NOINK);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rz;
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

function pile(scene, n, cx, y, cz, spread, seedBase = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const r = (k) => {
      const x = Math.sin((seedBase + i) * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    g.add(flatNote(scene, scribbleNoteTex(seedBase * 7 + i),
      cx + (r(1) - 0.5) * spread, y + i * 0.004, cz + (r(2) - 0.5) * spread * 0.7,
      r(3) * Math.PI));
  }
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- build + cast
let A = {}, notes = {}, props = {};
const ALL = [];

export function buildWorld(scene) {
  skyDome(scene, "day");
  applyLight(scene, "day");
  clouds(scene, "day");
  garage(scene);
  restaurant(scene);
  breakRoom(scene);

  props.machineGarage = vendingMachine(scene, 0, -3);
  props.machineExt = vendingMachine(scene, 63.4, -3.2);
  props.machineBreak = vendingMachine(scene, -60, -4.2);
  props.bench = bench(scene);
  props.box = woodenBoxMesh(); props.box.position.set(3.2, 0.995, -3.85); scene.add(props.box);
  props.boxHeld = woodenBoxMesh(); props.boxHeld.visible = false; scene.add(props.boxHeld);
  props.suitcase = suitcaseMesh(); props.suitcase.visible = false; scene.add(props.suitcase);
  // $75 tag leaning against the machine (hook + coda callback)
  props.tag = new Note(noteTex("$75  AS-IS", 5, 320, 220), 0.42, 0.3);
  props.tag.mesh.rotation.set(-1.25, 0, 0.12);
  props.tag.mesh.position.set(0.5, 0.16, -2.5);
  scene.add(props.tag.mesh);

  A = {
    narrator: new Actor(OUTFITS.narrator, { h: 2.05, seed: 3 }),
    gus: new Actor(OUTFITS.gus, { h: 2.0, seed: 7 }),
    mara: new Actor(OUTFITS.mara, { h: 2.05, seed: 11 }),
    cow1: new Actor(OUTFITS.cow1, { h: 2.05, seed: 13 }),
    cow2: new Actor(OUTFITS.cow2, { h: 1.98, seed: 17 }),
    cow3: new Actor(OUTFITS.cow3, { h: 2.05, seed: 19 }),
  };
  for (const k in A) { scene.add(A[k].root); ALL.push(A[k]); }

  // full-frame insert notes (portrait paper to fill the 9:16 frame, big handwriting)
  const INSERT_W = 0.78, INSERT_H = 1.02;
  notes.hope = new Note(bigNoteTex("If you're reading this, I hope things got better.", 11), INSERT_W, INSERT_H);
  notes.job = new Note(bigNoteTex("Got the job today. First paycheck next Friday.", 12), INSERT_W, INSERT_H);
  notes.dave = new Note(bigNoteTex("Good luck today, Dave.", 13), INSERT_W, INSERT_H);
  notes.hope.mesh.rotation.z = 0.035;
  notes.job.mesh.rotation.z = -0.045;
  notes.dave.mesh.rotation.z = 0.028;
  // held / slipping / falling notes
  notes.held = new Note(scribbleNoteTex(21)); notes.held2 = new Note(scribbleNoteTex(22));
  notes.slip1 = new Note(scribbleNoteTex(23)); notes.slip2 = new Note(scribbleNoteTex(24));
  notes.slip3 = new Note(scribbleNoteTex(25)); notes.slip4 = new Note(scribbleNoteTex(26));
  notes.peek = new Note(scribbleNoteTex(27), 0.26, 0.19);
  notes.peek.mesh.rotation.set(-0.12, 0, 0.38);
  notes.peek.mesh.position.set(-60.18, 0.6, -3.74);
  notes.fall1 = new Note(scribbleNoteTex(31), 0.3, 0.215);
  notes.fall1.mesh.rotation.x = -1.2;
  notes.fall = [];
  for (let i = 0; i < 5; i++) {
    const n = new Note(scribbleNoteTex(40 + i), 0.26, 0.19);
    n.mesh.rotation.x = -1.2;
    notes.fall.push(n);
  }
  for (const k in notes) if (notes[k] && notes[k].mesh) scene.add(notes[k].mesh);
  for (const n of notes.fall) scene.add(n.mesh);

  // bench-top close-up notes: the date sweep + the yellowed oldest (N28/N29)
  notes.dated = new Note(noteTex("Tuesday.  June 2014", 33, 560, 380), 0.4, 0.27);
  notes.dated.mesh.rotation.set(-1.35, 0, 0.2);
  notes.dated.mesh.position.set(3.18, 1.0, -3.82);
  notes.oldest = new Note(noteTex("Summer, 2014", 34, 560, 380, "#e6d3a8"), 0.38, 0.26);
  notes.oldest.mesh.rotation.set(-1.35, 0, -0.15);
  notes.oldest.mesh.position.set(3.22, 1.005, -3.85);
  scene.add(notes.dated.mesh, notes.oldest.mesh);

  // floor notes leaning against the machine for N48/N49 (readable at low angle)
  notes.floor1 = new Note(noteTex("Terrible Tuesday. Again.", 15, 480, 320), 0.34, 0.245);
  notes.floor1.mesh.rotation.set(-1.15, 0, 0.06);
  notes.floor1.mesh.position.set(-0.55, 0.17, -2.32);
  notes.floor2 = new Note(noteTex("Got the job today. First paycheck next Friday.", 12, 480, 320), 0.36, 0.26);
  notes.floor2.mesh.rotation.set(-1.1, 0, -0.08);
  notes.floor2.mesh.position.set(-0.08, 0.18, -2.5);
  scene.add(notes.floor1.mesh, notes.floor2.mesh);

  // piles: growing heap under the slot (N23+), reading scatter (N35+), bench stacks (N24-N31)
  props.heap = pile(scene, 14, 0.25, 0.015, -2.1, 1.1, 31);
  props.scatter = pile(scene, 16, 0.4, 0.015, -1.3, 2.6, 47);
  props.benchPile = pile(scene, 8, 3.2, 1.0, -3.75, 0.7, 61);
  // notes rowed inside the box (N53)
  props.boxNotes = new THREE.Group();
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
    props.boxNotes.add(flatNote(scene, scribbleNoteTex(70 + r * 4 + c),
      3.2 + (c - 1.5) * 0.155, 1.27 + r * 0.012, -3.85 + (r - 0.5) * 0.2, (r + c) * 0.35, 0.13, 0.095));
  }
  scene.add(props.boxNotes);

  return { A, actors: ALL };
}

// ---------------------------------------------------------------- posing
const vis = (a, v) => { a.root.visible = v; };
function place(a, f, x, z, facing, pose) {
  vis(a, true);
  a.at(x, 0, z);
  a.facing = facing;
  a.update(f, pose);
}
const hideAll = () => { for (const a of ALL) vis(a, false); };
const hideNotes = () => {
  for (const k in notes) if (notes[k] && notes[k].mesh) notes[k].mesh.visible = false;
  for (const n of notes.fall) n.mesh.visible = false;
  props.boxHeld.visible = false;
};

function slipNote(note, f, f0, dur, from, to) {
  note.mesh.visible = true;
  const t = smootherstep(clamp((f - f0) / dur, 0, 1));
  note.at(lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t));
}

/** the machine's slide position during the truck push (N13): starts with the walk */
function machXAt(f) { return 63.4 - clamp(f - 664, 0, 80) * 0.048; }

// camera kicks: hum shake / wiggle / tap / screwdriver clunk / note landing
const KICKS = [[427, 0.02], [901, 0.03], [931, 0.03], [1008, 0.04], [1130, 0.02]];

// per-shot prop visibility
const V = {
  tag: new Set(["N01", "N02", "N03", "N57", "N58", "N59", "N60"]),
  heap: new Set(["N23", "N36", "N41", "N47", "N50", "N57", "N59", "N60"]),
  scatter: new Set(["N35", "N36", "N41", "N47", "N48", "N49", "N50", "N57", "N59", "N60"]),
  benchPile: new Set(["N24", "N25", "N26", "N27", "N28", "N29", "N30", "N31"]),
  box: new Set(["N25", "N26", "N27", "N30", "N31", "N51", "N52", "N53"]),
  boxNotes: new Set(["N53"]),
  dated: new Set(["N28"]),
  oldest: new Set(["N29"]),
  floor1: new Set(["N48"]),
  floor2: new Set(["N49"]),
  peek: new Set(["N45", "N46"]),
};

export function update(f, ctx) {
  hideAll();
  hideNotes();
  const s = shotAt(f);

  // machine placement: one visible instance per set (the ext machine is SOLD after N13)
  props.machineGarage.visible = s.set === "g";
  props.machineExt.visible = s.set === "e" && f < 2883;
  props.machineBreak.visible = s.set === "b";
  props.machineGarage.position.x = 0;
  props.machineExt.position.x = 63.4;
  props.bench.visible = s.set !== "b";
  props.suitcase.visible = false;
  props.tag.mesh.visible = V.tag.has(s.id);
  props.heap.visible = V.heap.has(s.id);
  if (props.heap.visible) {
    const n = s.id === "N23" ? Math.floor((f - 1215) / 7) : 14;
    props.heap.children.forEach((m, i) => { m.visible = i < Math.min(n, 14); });
  }
  props.scatter.visible = V.scatter.has(s.id);
  props.benchPile.visible = V.benchPile.has(s.id);
  props.box.visible = V.box.has(s.id);
  props.boxNotes.visible = V.boxNotes.has(s.id);
  notes.dated.mesh.visible = V.dated.has(s.id);
  notes.oldest.mesh.visible = V.oldest.has(s.id);
  notes.floor1.mesh.visible = V.floor1.has(s.id);
  notes.floor2.mesh.visible = V.floor2.has(s.id);
  notes.peek.mesh.visible = V.peek.has(s.id);
  if (notes.peek.mesh.visible) notes.peek.mesh.rotation.z = 0.1 + Math.sin(f * 2.1) * 0.02;

  switch (s.id) {
    // ---- hook
    case "N01": break;                                        // tag CU, nobody in frame
    case "N02":
      place(A.narrator, f, 1.15, -1.6, -1, { mode: "stand", expr: "neutral" });
      break;
    case "N03": {
      const t = clamp((f - 96) / 70, 0, 1);
      place(A.narrator, f, lerp(1.15, 1.5, t), -1.85, -1, { mode: "stand", expr: "neutral", bobY: Math.sin(f * 0.7) * 0.006 });
      break;
    }
    // ---- restaurant
    case "N04": break;                                        // establisher, no cast
    case "N05": {                                             // narrator walks in
      const t = clamp((f - 224) / 52, 0, 1);
      place(A.narrator, f, lerp(54.2, 56.0, t), -2.5, 1,
        { mode: "stroll", phase: walk(f, 224, 0.65, 0.72).phase, expr: "neutral" });
      place(A.gus, f, 58.2, -4.6, 1, { mode: "stand", expr: "smile" });
      break;
    }
    case "N06":                                               // the owner wants it gone
      place(A.gus, f, 61.9, -4.0, 1, { mode: "stand", expr: "smile" });
      place(A.narrator, f, 62.75, -2.6, -1, { mode: "stand", expr: "neutral" });
      break;
    case "N07":                                               // rust macro
      props.machineExt.position.x = 63.4;
      break;
    case "N08":                                               // barely worked: weak shudder
      props.machineExt.position.x = 63.4 + (f < 410 ? Math.sin(f * 1.3) * 0.003 : 0);
      break;
    case "N09":                                               // hummed: shake on the word
      props.machineExt.position.x = 63.4 + (f >= 425 && f <= 468 ? Math.sin((f - 425) * 1.7) * 0.009 : 0);
      place(A.gus, f, 59.3, -4.3, 1, { mode: "stand", expr: "smile" });
      break;
    case "N10":                                               // figured I'd clean it up
      place(A.narrator, f, 62.55, -2.35, -1, { mode: "stand", expr: "neutral", bobY: Math.sin(f * 0.8) * 0.006 });
      break;
    case "N11":                                               // fix the coin slot
      place(A.narrator, f, 62.6, -2.6, -1, { mode: "stand", expr: "stern" });
      break;
    case "N12":                                               // a weekend project (face CU)
      place(A.narrator, f, 62.6, -2.35, -1, { mode: "stand", expr: "smile" });
      break;
    case "N13": {                                             // load into the truck
      const mx = machXAt(f);
      props.machineExt.position.x = mx;
      const ph = walk(f, 664, 0.96, 0.78).phase;
      place(A.narrator, f, mx - 0.85, -2.9, -1, { mode: "stroll", phase: ph, expr: "neutral" });
      place(A.gus, f, mx + 0.85, -2.9, -1, { mode: "stroll", phase: ph + 0.5, expr: "smile" });
      break;
    }
    // ---- the fight
    case "N14":                                               // scrubbing
      place(A.narrator, f, 1.05, -2.5, -1,
        { mode: "stand", expr: "whistle", bobY: Math.sin(f * 0.9) * 0.008 });
      break;
    case "N15":                                               // refused to come off
      place(A.narrator, f, 0.6, -2.3, -1, { mode: "stand", expr: "stern", bobY: Math.sin(f * 1.2) * 0.01 });
      break;
    case "N16":                                               // wiggled
      props.machineGarage.position.x = Math.sin((f - 899) * 2.2) * 0.007;
      place(A.narrator, f, 1.2, -2.1, -1, { mode: "stand", expr: "stern" });
      break;
    case "N17":                                               // tapped
      place(A.narrator, f, 1.05, -2.0, -1, { mode: "stand", expr: "stern" });
      break;
    case "N18": {                                             // impatient + screwdriver
      const lunge = smootherstep(clamp((f - 996) / 22, 0, 1));
      place(A.narrator, f, lerp(1.5, 0.55, lunge), lerp(-1.95, -2.3, lunge), -1,
        { mode: "stand", expr: f < 1000 ? "stern" : "shock" });
      break;
    }
    case "N19":                                               // something slid out
      slipNote(notes.slip1, f, 1040, 50, [0.14, 0.78, -2.6], [0.28, 0.72, -2.48]);
      break;
    case "N20": {                                             // falls + lands
      const t = easeIn(clamp((f - 1109) / 24, 0, 1));
      notes.fall1.mesh.visible = true;
      notes.fall1.at(lerp(0.28, 0.32, t), lerp(0.72, 0.11, t), lerp(-2.48, -2.42, t));
      break;
    }
    case "N21": {                                             // first one
      notes.fall1.mesh.visible = true;
      notes.fall1.at(0.32, 0.11, -2.42);
      const t = clamp((f - 1157) / 25, 0, 1);
      place(A.narrator, f, lerp(1.15, 0.85, t), -1.9, -1,
        { mode: t < 1 ? "stroll" : "stand", phase: walk(f, 1157, 0.5, 0.72).phase, expr: "nervous" });
      break;
    }
    case "N22": {                                             // then dozens
      for (let i = 0; i < 3; i++) {
        const c = (f - 1186 - i * 8) % 36;
        if (f - 1186 - i * 8 < 0) continue;
        const t2 = c / 36;
        const n = notes.fall[i];
        const drop = easeIn(clamp(t2 * 1.15, 0, 1));
        n.mesh.visible = true;
        n.at(0.14 + 0.18 * t2 + i * 0.03, lerp(0.95, 0.05, drop), -2.6 + 0.16 * t2 + (i % 2) * 0.05);
      }
      place(A.narrator, f, 0.8, -2.0, -1, { mode: "stand", expr: "shock" });
      break;
    }
    case "N23": {                                             // then hundreds: the pour
      const t = clamp((f - 1215) / 50, 0, 1);
      place(A.narrator, f, lerp(1.05, 1.6, t), lerp(-1.7, -1.15, t), -1,
        { mode: "stand", expr: f < 1280 ? "shock" : "nervous" });
      notes.fall1.mesh.visible = true;
      notes.fall1.at(0.32, 0.11, -2.42); // the landed first note stays
      if (f < 1315) {
        for (let i = 0; i < notes.fall.length; i++) {
          const c = (f - 1225 - i * 9) % 42;
          if (f - 1225 - i * 9 < 0) continue;
          const t2 = c / 42;
          const n = notes.fall[i];
          const drop = easeIn(clamp(t2 * 1.15, 0, 1));
          n.mesh.visible = true;
          n.at(0.14 + 0.16 * t2 + i * 0.02, lerp(1.0, 0.05, drop), -2.6 + 0.18 * t2 + (i % 2) * 0.06);
        }
      }
      break;
    }
    // ---- reading
    case "N24":                                               // folded tight
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: "neutral" });
      notes.held.mesh.visible = true;
      notes.held.at(2.62, 1.34, -2.72);
      break;
    case "N25":                                               // a tiny letter
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: "neutral" });
      notes.held.mesh.visible = true;
      notes.held.at(2.72, 1.32, -2.8);
      break;
    case "N26":                                               // weren't receipts
      place(A.narrator, f, 3.0, -3.1, -1, { mode: "stand", expr: "neutral" });
      notes.held.mesh.visible = true;
      notes.held.at(2.8, 1.3, -2.95);
      break;
    case "N27":                                               // all handwritten
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: "neutral" });
      break;
    case "N28": break;                                        // dated (CU on the note)
    case "N29": break;                                        // the oldest (CU)
    case "N30": {                                             // some were jokes
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: "grin" });
      const t1 = clamp((f - 1672) / 36, 0, 1);
      if (t1 < 1) {
        notes.held.mesh.visible = true;
        notes.held.at(2.62 - t1 * 0.5, 1.34 - t1 * 0.22, -2.72);
      }
      break;
    }
    case "N31": {                                             // terrible Tuesdays
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: f < 1750 ? "grin" : "neutral" });
      const t2 = clamp((f - 1709) / 45, 0, 1);
      if (t2 > 0) {
        notes.held2.mesh.visible = true;
        notes.held2.at(2.62 + (1 - t2) * 0.5, 1.34 - (1 - t2) * 0.22, -2.72);
      }
      break;
    }
    case "N32": notes.hope.mesh.visible = true; notes.hope.at(0, 1.35, -1.6); break;
    case "N33": notes.job.mesh.visible = true; notes.job.at(0, 1.3, -1.6); break;
    case "N34": notes.dave.mesh.visible = true; notes.dave.at(0, 1.32, -1.6); break;
    case "N35":                                               // six straight hours
      place(A.narrator, f, 0.55, -1.45, 1, { mode: "sit", expr: "neutral" });
      break;
    case "N36":                                               // emotionally invested
      place(A.narrator, f, 0.55, -1.45, 1, { mode: "sit", expr: "dazed" });
      break;
    // ---- flashback
    case "N37": break;                                        // break room wide
    case "N38":                                               // Mara slips the first note
      place(A.mara, f, -59.05, -2.95, -1, { mode: "stand", expr: "whistle" });
      slipNote(notes.slip1, f, 2445, 60, [-59.0, 1.4, -2.9], [-60.12, 1.05, -3.75]);
      break;
    case "N39": {                                             // coworkers join
      const ex = clamp((f - 2577) / 70, 0, 1);
      place(A.mara, f, lerp(-59.05, -57.2, ex), -2.95, 1,
        { mode: "stroll", phase: walk(f, 2577, 0.82).phase, expr: "smile" });
      place(A.cow1, f, -59.3, -3.15, -1, { mode: "stand", expr: "grin" });
      place(A.cow2, f, -62.4, -2.1, 1, { mode: "stand", expr: "grin" });
      slipNote(notes.slip2, f, 2585, 55, [-59.25, 1.4, -3.1], [-60.12, 1.05, -3.75]);
      notes.slip3.mesh.visible = true;
      notes.slip3.at(-62.35, 1.42, -2.05);
      break;
    }
    case "N40": {                                             // the tradition cycles
      const cyc = Math.floor((f - 2635) / 58) % 3;
      const who = cyc === 0 ? A.cow3 : cyc === 1 ? A.cow2 : A.cow1;
      place(who, f, -59.25, -3.05, -1, { mode: "stand", expr: cyc === 0 ? "grin" : "smile" });
      const seg = 2635 + Math.floor((f - 2635) / 58) * 58;
      slipNote(cyc === 0 ? notes.slip4 : cyc === 1 ? notes.slip2 : notes.slip3, f, seg + 8, 40,
        [-59.2, 1.42, -3.0], [-60.12, 1.05, -3.75]);
      break;
    }
    // ---- the strange part
    case "N41":                                               // a-roll: here's the strange part
      place(A.narrator, f, 0.6, -2.2, 1, { mode: "stand", expr: "stern" });
      break;
    case "N42": {                                             // changed owners twice
      const t = clamp((f - 2890) / 58, 0, 1);
      const gx = lerp(58.2, 59.6, t);
      const gz = lerp(-4.5, -3.2, t);
      place(A.gus, f, gx, gz, 1,
        { mode: "stroll", phase: walk(f, 2890, 0.62, 0.7).phase, expr: "dazed" });
      if (t > 0.05) {
        props.boxHeld.visible = true;
        props.boxHeld.scale.setScalar(1);
        props.boxHeld.position.set(gx + 0.28, 1.12, gz + 0.55);
        props.boxHeld.rotation.y = 0.4;
      }
      break;
    }
    case "N43": {                                             // Mara moves away
      const t = clamp((f - 2952) / 64, 0, 1);
      const mx = lerp(56.6, 58.9, t);
      place(A.mara, f, mx, -2.4, 1,
        { mode: "stroll", phase: walk(f, 2952, 0.6, 0.72).phase, expr: "neutral" });
      props.suitcase.visible = true;
      props.suitcase.position.set(mx - 0.34, 0.02 + Math.abs(Math.sin(f * 0.9)) * 0.01, -2.28);
      props.suitcase.rotation.y = 0.15;
      break;
    }
    case "N44": break;                                        // nobody knew: wide pan
    case "N45": break;                                        // never emptied (peek trembles)
    case "N46": break;                                        // waiting for somebody
    // ---- kept me up
    case "N47":                                               // kept me up that night
      place(A.narrator, f, 0.5, -1.5, 1, { mode: "sit", expr: "dazed" });
      break;
    case "N48":                                               // bad Tuesday?
      place(A.narrator, f, 0.55, -1.5, 1, { mode: "sit", expr: "dazed" });
      break;
    case "N49":                                               // got the job — kept it?
      place(A.narrator, f, 0.55, -1.5, 1, { mode: "sit", expr: "dazed" });
      break;
    case "N50": {                                             // no idea it's still there
      const t = smootherstep(clamp((f - 3551) / 100, 0, 1));
      place(A.narrator, f, 0.55, -1.5, 1, { mode: "sit", expr: "neutral" });
      notes.held.mesh.visible = true;
      notes.held.at(0.5, lerp(1.3, 1.62, t), -2.3);
      break;
    }
    // ---- the box
    case "N51":                                               // didn't throw one away
      place(A.narrator, f, 2.85, -2.95, -1, { mode: "stand", expr: "relief" });
      notes.held.mesh.visible = true;
      notes.held.at(2.88, 1.12, -3.25);
      break;
    case "N52":                                               // cleaned up an old box
      place(A.narrator, f, 2.45, -3.1, -1, { mode: "stand", expr: "neutral" });
      break;
    case "N53":                                               // organized by year
      place(A.narrator, f, 2.45, -3.1, -1, { mode: "stand", expr: "relief", bobY: Math.sin(f * 0.8) * 0.006 });
      break;
    case "N54": {                                             // drove them back: the pass
      place(A.narrator, f, 56.9, -2.7, 1, { mode: "stand", expr: "smile" });
      place(A.gus, f, 58.1, -2.7, -1, { mode: "stand", expr: "neutral" });
      const t = clamp((f - 3870) / 50, 0, 1);
      if (t > 0) {
        props.boxHeld.visible = true;
        props.boxHeld.scale.setScalar(0.85);
        props.boxHeld.position.set(lerp(57.4, 57.75, t), 0.95, -2.5);
        props.boxHeld.rotation.y = -0.3;
      }
      break;
    }
    case "N55": {                                             // recognized the handwriting
      place(A.gus, f, 58.15, -2.65, -1, { mode: "stand", expr: f < 4000 ? "neutral" : "relief" });
      notes.held.mesh.visible = true;
      notes.held.at(58.05, 1.45, -2.6);
      props.boxHeld.visible = true;
      props.boxHeld.scale.setScalar(0.85);
      props.boxHeld.position.set(58.45, 0.19, -2.35);
      props.boxHeld.rotation.y = 0.5;
      break;
    }
    case "N56": {                                             // finding the writers
      const t = smootherstep(clamp((f - 4037) / 70, 0, 1));
      place(A.gus, f, 58.15, -2.65, -1, { mode: "stand", expr: "relief" });
      notes.held.mesh.visible = true;
      notes.held.at(58.08, lerp(1.45, 1.75, t), -2.6);
      props.boxHeld.visible = true;
      props.boxHeld.scale.setScalar(0.85);
      props.boxHeld.position.set(58.45, 0.19, -2.35);
      props.boxHeld.rotation.y = 0.5;
      break;
    }
    // ---- coda
    case "N57": {                                             // still sits in my garage
      const pat = f >= 4130 && f <= 4170 ? Math.sin((f - 4130) * 0.5) * 0.012 : 0;
      place(A.narrator, f, 0.75, -1.85, -1,
        { mode: "stand", expr: "smile", bobY: pat });
      break;
    }
    case "N58": {                                             // doesn't work well
      props.machineGarage.position.x = Math.sin((f - 4203) * 1.4) * 0.004;
      place(A.narrator, f, 1.5, -1.7, -1, { mode: "stand", expr: "neutral" });
      break;
    }
    case "N59":                                               // it never did
      place(A.narrator, f, 1.15, -1.85, -1, { mode: "stand", expr: "grin" });
      break;
    case "N60":                                               // ...remembered more than any of us
      place(A.narrator, f, 0.8, -1.85, -1,
        { mode: "stand", expr: f < 4300 ? "smile" : "neutral" });
      break;
  }

  ctx.kick = KICKS.reduce(([x, y], [f0, amp]) => {
    const [kx, ky] = kick(f, f0, amp);
    return [x + kx, y + ky];
  }, [0, 0]);
}
