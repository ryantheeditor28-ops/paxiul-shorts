// CAST for "The $75 Vending Machine" (r/AmazingStories, u/Specialbrew1987).
// Outfits follow the stickman style bible: pure WHITE heads, black stick limbs with dot hands,
// simple flat-color body blobs with ink outlines, NO nose, minimal faces.
// Also: prop textures (vending machine, note cards, wooden box) and small prop builders.
import * as THREE from "three";
import { rng } from "./lib/paint.js";
import { ctex } from "./lib/paint.js";

// ------------------------------------------------------------------ outfits
// skin: pure white per style bible. boots read as dark stick feet (no shoe detail).
export const OUTFITS = {
  // the narrator - weekend-project work clothes
  narrator: { jacket: "#5f7050", pants: "#3a4048", boots: "#2e2e33", belt: "#2a2a30", buttons: "#d9d6c8", skin: "#ffffff", seed: 3 },
  // Gus - the old owner: stout, warm, apron-ish brown over cream, grey moustache + hair
  gus: { jacket: "#9a6a44", pants: "#4a4038", boots: "#3a332c", buttons: "#e8e2d2", moustache: "#8a8578", hat: "hair", hair: "#8a8578", skin: "#ffffff", build: "stout", seed: 7 },
  // the night-shift worker - long dark coat + knit cap, tired posture
  mara: { jacket: "#3a3f52", pants: "#33363f", boots: "#2a2a30", hat: "cap", cap: "#7a3a3a", skin: "#ffffff", seed: 11 },
  // break-room coworkers (the tradition spreads)
  cow1: { jacket: "#2f7a8a", pants: "#4a4038", boots: "#3a332c", hat: "hair", hair: "#2a201a", skin: "#ffffff", seed: 13 },
  cow2: { jacket: "#c98f2a", pants: "#5a4438", boots: "#4a3426", hat: "hair", hair: "#5a3b2a", skin: "#ffffff", seed: 17 },
  cow3: { jacket: "#8c3b4a", pants: "#3b3f52", boots: "#2e2e33", hat: "cap", cap: "#3f6fb5", skin: "#ffffff", seed: 19 },
  // the kid watching the machine
  kid: { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#3b5b9a", hat: "cap", cap: "#e2453c", build: "kid", skin: "#ffffff", seed: 23 },
};

// ------------------------------------------------------------------ vending machine
// Painted front panel for the machine box: navy body, glass with soda rows, button pad,
// coin slot, dispenser flap, faint rust streaks. Ink outlines come from the world ink pass.
export const vendingTex = () => ctex("vending", 512, 1024, (g, r) => {
  // body
  g.fillStyle = "#23364e";
  g.fillRect(0, 0, 512, 1024);
  // subtle vertical panel gradient
  const gr = g.createLinearGradient(0, 0, 0, 1024);
  gr.addColorStop(0, "rgba(255,255,255,0.10)");
  gr.addColorStop(0.7, "rgba(0,0,0,0.05)");
  gr.addColorStop(1, "rgba(0,0,0,0.18)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 1024);
  // rust streaks near the edges and bottom (loud enough to read as "rusty" in CUs)
  for (let i = 0; i < 40; i++) {
    const x = r() < 0.5 ? r() * 90 : 512 - r() * 90;
    const y = 560 + r() * 440;
    g.strokeStyle = `rgba(140,78,40,${0.18 + r() * 0.3})`;
    g.lineWidth = 4 + r() * 10;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() * 10 - 5), y + 30 + r() * 80);
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    g.fillStyle = `rgba(150,84,44,${0.12 + r() * 0.2})`;
    g.beginPath();
    g.arc(r() < 0.5 ? r() * 90 : 512 - r() * 90, 620 + r() * 380, 6 + r() * 22, 0, Math.PI * 2);
    g.fill();
  }
  // glass window
  g.fillStyle = "#141f28";
  g.fillRect(52, 60, 408, 560);
  g.strokeStyle = "#0c1218";
  g.lineWidth = 14;
  g.strokeRect(52, 60, 408, 560);
  // glass shine
  g.fillStyle = "rgba(190,220,235,0.10)";
  g.beginPath();
  g.moveTo(80, 60); g.lineTo(180, 60); g.lineTo(90, 620); g.lineTo(52, 620);
  g.closePath(); g.fill();
  // soda rows (4 shelves: rows 0/2/3 = cans, row 1 = PAXIUL CHIPS bags)
  const cols = ["#c0392b", "#e67e22", "#27ae60", "#2980b9", "#8e44ad", "#d4b23a"];
  for (let row = 0; row < 4; row++) {
    const y = 120 + row * 128;
    // shelf line
    g.fillStyle = "#394a5c";
    g.fillRect(52, y + 92, 408, 16);
    if (row === 1) {
      // Paxiul Chips bags (brand watermark lives inside the machine too)
      const bagCols = ["#d9534f", "#f0ad4e", "#5cb85c"];
      for (let col = 0; col < 3; col++) {
        const x = 86 + col * 130;
        g.fillStyle = bagCols[col];
        g.beginPath();
        g.roundRect(x, y - 2, 82, 100, 6);
        g.fill();
        g.strokeStyle = "rgba(10,14,18,0.65)";
        g.lineWidth = 5;
        g.stroke();
        g.fillStyle = "rgba(0,0,0,0.25)";
        g.fillRect(x + 3, y - 2, 76, 8);
        g.fillStyle = "#f7f2e4";
        g.beginPath();
        g.roundRect(x + 8, y + 26, 66, 40, 4);
        g.fill();
        g.fillStyle = "#23364e";
        g.textAlign = "center";
        g.font = "bold 14px sans-serif";
        g.fillText("PAXIUL", x + 41, y + 43);
        g.font = "bold 11px sans-serif";
        g.fillText("CHIPS", x + 41, y + 58);
      }
      continue;
    }
    for (let col = 0; col < 3; col++) {
      const x = 90 + col * 130;
      const c = cols[(row * 3 + col) % cols.length];
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x, y, 74, 96, 10);
      g.fill();
      g.strokeStyle = "rgba(10,14,18,0.65)";
      g.lineWidth = 5;
      g.stroke();
      // can label band
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.fillRect(x + 8, y + 34, 58, 22);
    }
  }
  // button pad
  g.fillStyle = "#182535";
  g.fillRect(52, 660, 300, 180);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      g.fillStyle = "#5a6a7a";
      g.beginPath();
      g.roundRect(72 + col * 70, 680 + row * 52, 52, 36, 6);
      g.fill();
      g.strokeStyle = "#0e161e";
      g.lineWidth = 3;
      g.stroke();
    }
  }
  // coin slot plate
  g.fillStyle = "#4a5a6a";
  g.beginPath();
  g.roundRect(380, 672, 88, 160, 8);
  g.fill();
  g.strokeStyle = "#0e161e";
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = "#0e161e";
  g.fillRect(400, 700, 48, 10); // the slot
  g.fillStyle = "#c8d4dc";
  g.font = "bold 20px sans-serif";
  g.textAlign = "center";
  g.fillText("COINS", 424, 748);
  // dispenser flap
  g.fillStyle = "#16222e";
  g.beginPath();
  g.roundRect(52, 880, 408, 100, 10);
  g.fill();
  g.strokeStyle = "#0c1218";
  g.lineWidth = 10;
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.12)";
  g.fillRect(70, 892, 372, 14);
  // top sign band
  g.fillStyle = "#e8e2d2";
  g.beginPath();
  g.roundRect(90, 8, 332, 40, 8);
  g.fill();
  g.strokeStyle = "#0e161e";
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = "#23364e";
  g.font = "bold 26px sans-serif";
  g.textAlign = "center";
  g.fillText("P A X I U L", 256, 37);
});

/** darker painted side panel for the machine (plain metal with vents) */
export const vendingSideTex = () => ctex("vendingSide", 256, 1024, (g, r) => {
  g.fillStyle = "#1e2e42";
  g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(40, 120 + i * 90, 176, 26);
  }
  for (let i = 0; i < 18; i++) {
    g.strokeStyle = `rgba(140,78,40,${0.16 + r() * 0.28})`;
    g.lineWidth = 3 + r() * 8;
    g.beginPath();
    const x = r() * 256;
    g.moveTo(x, 460 + r() * 440);
    g.lineTo(x + (r() * 8 - 4), 520 + r() * 420);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(150,84,44,${0.12 + r() * 0.22})`;
    g.beginPath();
    g.arc(r() * 256, 560 + r() * 380, 5 + r() * 18, 0, Math.PI * 2);
    g.fill();
  }
});

// ------------------------------------------------------------------ note cards
const HAND_FONTS = ["Segoe Print", "Comic Sans MS", "cursive"];
/** big readable note for close-up inserts: white paper, handwriting, slight rotation.
 *  paper: base colour — pass a warmer tone for aged notes. */
export function noteTex(text, seed = 1, w = 640, h = 420, paper = "#f7f2e4") {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  const r = rng(seed);
  // paper
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate((r() * 4 - 2) * Math.PI / 180);
  g.fillStyle = paper;
  g.beginPath();
  g.roundRect(-w / 2 + 14, -h / 2 + 12, w - 28, h - 24, 8);
  g.fill();
  g.strokeStyle = "rgba(60,50,40,0.35)";
  g.lineWidth = 3;
  g.stroke();
  // age stains on tinted (old) paper
  if (paper !== "#f7f2e4") {
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(120,90,40,${0.05 + r() * 0.09})`;
      g.beginPath();
      g.arc(-w / 2 + 40 + r() * (w - 80), -h / 2 + 30 + r() * (h - 60), 8 + r() * 26, 0, Math.PI * 2);
      g.fill();
    }
  }
  // fold creases
  g.strokeStyle = "rgba(120,105,80,0.25)";
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(-w / 2 + 20, 0); g.lineTo(w / 2 - 20, 0); g.stroke();
  g.beginPath(); g.moveTo(0, -h / 2 + 18); g.lineTo(0, h / 2 - 18); g.stroke();
  // handwriting
  g.fillStyle = "#2c2a33";
  const font = HAND_FONTS.find((f) => f === "Segoe Print") || HAND_FONTS[0];
  g.font = `28px ${font}, cursive`;
  g.textAlign = "center";
  const lines = wrap(g, text, w - 90);
  const lh = 40;
  let y = -((lines.length - 1) * lh) / 2 + 10;
  for (const line of lines) { g.fillText(line, 0, y); y += lh; }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** small scribble note for background props (unreadable at distance) */
export function scribbleNoteTex(seed = 2, w = 256, h = 320) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  const r = rng(seed);
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate((r() * 6 - 3) * Math.PI / 180);
  g.fillStyle = "#f3ecd8";
  g.beginPath();
  g.roundRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 6);
  g.fill();
  g.strokeStyle = "rgba(60,50,40,0.4)";
  g.lineWidth = 2.5;
  g.stroke();
  g.strokeStyle = "rgba(44,42,51,0.8)";
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const y = -h / 2 + 44 + i * 40;
    g.beginPath();
    g.moveTo(-w / 2 + 30, y);
    let x = -w / 2 + 30;
    const xEnd = w / 2 - 20 - r() * 60;
    while (x < xEnd) {
      x += 10 + r() * 14;
      g.lineTo(x, y + (r() * 10 - 5));
    }
    g.stroke();
  }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function wrap(g, text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// ------------------------------------------------------------------ set textures
/** warm break-room floor: light linoleum tiles with grime */
export const linoTex = () => ctex("lino", 512, 512, (g, r) => {
  g.fillStyle = "#b8a98c";
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? "#b8a98c" : "#c2b394";
    g.fillRect(x * 128, y * 128, 128, 128);
    g.strokeStyle = "rgba(70,60,45,0.35)";
    g.lineWidth = 3;
    g.strokeRect(x * 128, y * 128, 128, 128);
  }
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(70,55,35,${0.03 + r() * 0.06})`;
    g.beginPath();
    g.arc(r() * 512, r() * 512, 1 + r() * 7, 0, Math.PI * 2);
    g.fill();
  }
});

/** garage concrete floor */
export const concreteTex = () => ctex("concrete", 512, 512, (g, r) => {
  g.fillStyle = "#9a978f";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${60 + r() * 60 | 0},${58 + r() * 55 | 0},${55 + r() * 50 | 0},${0.05 + r() * 0.1})`;
    g.beginPath();
    g.arc(r() * 512, r() * 512, 8 + r() * 60, 0, Math.PI * 2);
    g.fill();
  }
  // cracks
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = "rgba(50,48,45,0.4)";
    g.lineWidth = 1.5 + r() * 2;
    g.beginPath();
    let x = r() * 512, y = r() * 512;
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += r() * 70 - 35; y += r() * 70 - 35; g.lineTo(x, y); }
    g.stroke();
  }
  // control joints
  g.strokeStyle = "rgba(50,48,45,0.35)";
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
  g.beginPath(); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
});

/** restaurant exterior wall: warm plaster */
export const plasterTex = () => ctex("plaster", 512, 512, (g, r) => {
  g.fillStyle = "#c8a678";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${140 + r() * 90 | 0},${105 + r() * 70 | 0},${60 + r() * 50 | 0},${0.05 + r() * 0.12})`;
    g.fillRect(r() * 512, r() * 512, 2 + r() * 10, 2 + r() * 8);
  }
});

/** painted sign board: the closing restaurant — unnamed in the story, so it wears the mark */
export const paxiulSignTex = () => ctex("paxiulSign", 512, 160, (g) => {
  g.fillStyle = "#7a3a2e";
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = "#3a1e18";
  g.lineWidth = 12;
  g.strokeRect(6, 6, 500, 148);
  g.fillStyle = "#f3e6c8";
  g.textAlign = "center";
  g.font = "bold 64px Georgia, serif";
  g.fillText("PAXIUL", 256, 68);
  g.font = "bold 28px Georgia, serif";
  g.fillText("R E S T A U R A N T", 256, 122);
});

/** painted sign board (generic, kept for reference) */
export const restaurantSignTex = (text = "EAT") => ctex("restSign" + text, 512, 160, (g, r) => {
  g.fillStyle = "#7a3a2e";
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = "#3a1e18";
  g.lineWidth = 12;
  g.strokeRect(6, 6, 500, 148);
  g.fillStyle = "#f3e6c8";
  g.font = "bold 72px Georgia, serif";
  g.textAlign = "center";
  g.fillText(text, 256, 104);
});
