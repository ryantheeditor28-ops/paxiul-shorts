// Character billboard cards: draw the 2D stickman (toonbase Pen API) onto a canvas each frame,
// put it on a camera-facing plane with the proven card shading. Cards live on layer NOINK (they
// carry their own plum ink; the world ink pass must never outline them). A soft contact-shadow
// blob sits on the ground under the feet.
import * as THREE from "three";
import { bodyFront, bodySide, Pen } from "./lib/toonbase.js";
import { cardShade } from "./lib/cardshade.js";
import { NOINK } from "./ink.js";
import { idle as idleOf, blinkAt } from "./motion.js";

// design space 600x1000 units, soles at y = 975; drawn at 0.8x for crisp ink at 1080p
const DW = 600, DH = 1000, PX = 0.8, SOLE = 975 / 1000;

let shadowTex = null;
function getShadowTex() {
  if (shadowTex) return shadowTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(20,16,24,0.55)");
  gr.addColorStop(0.55, "rgba(20,16,24,0.28)");
  gr.addColorStop(1, "rgba(20,16,24,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(cv);
  return shadowTex;
}

export class Actor {
  /**
   * @param outfit  toonbase outfit object (jacket/pants/boots/...)
   * @param opts    { h: card world height (m, default 2.05), seed }
   */
  constructor(outfit, opts = {}) {
    this.outfit = outfit;
    this.seed = opts.seed ?? 1;
    this.h = opts.h ?? 2.05;
    this.w = this.h * (DW / DH);
    this.side = false;          // draw side profile instead of front
    this.facing = 1;            // +1 right, -1 left (mirrors the card)
    this.pose = {};             // last drawn pose opts

    this.cv = document.createElement("canvas");
    this.cv.width = DW * PX; this.cv.height = DH * PX;
    this.g = this.cv.getContext("2d");
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;

    const mat = cardShade(new THREE.MeshLambertMaterial({
      map: this.tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false,
    }));
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.w, this.h), mat);
    this.mesh.layers.set(NOINK);
    this.mesh.castShadow = false; // cards get a painted blob shadow instead
    // soles (y = 975/1000 from the top of the card) sit on the ground:
    this.mesh.position.y = this.h * (SOLE - 0.5);

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(this.w * 0.9, this.w * 0.55),
      new THREE.MeshBasicMaterial({
        map: getShadowTex(), transparent: true, depthWrite: false, fog: false, opacity: 0.85,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.layers.set(NOINK);
    this.shadow.renderOrder = 1;

    this.root = new THREE.Group();
    this.root.add(this.mesh, this.shadow);
  }

  /** redraw the card for this frame's pose */
  draw(pose) {
    const p = { light: -2.1, seed: this.seed, ...this.pose, ...pose };
    const g = this.g;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.scale(PX, PX);
    (this.side ? bodySide : bodyFront)(new Pen(g), this.outfit, p);
    g.restore();
    this.tex.needsUpdate = true;
  }

  /** per-frame pose: redraw card, idle life, blink. (Billboarding is a separate step — see
   *  billboard() — because it needs THIS frame's final camera position.) */
  update(f, pose = {}) {
    const idle = idleOf(f, this.seed);
    const blink = blinkAt(f, this.seed + 0.37);
    this.draw({ ...pose, blink, light: pose.light ?? -2.1 });
    this.mesh.position.y = this.h * (SOLE - 0.5) + (pose.bobY ?? 0) + idle.bob;
    this.mesh.scale.x = this.facing < 0 ? -1 : 1;
    this.shadow.position.set(
      (pose.shadowDX ?? 0) * 0.4, 0.015, (pose.shadowDX ?? 0) * 0.2,
    );
  }

  /** face the card toward the current camera (call AFTER the camera is placed) */
  billboard(camera) {
    const dx = camera.position.x - this.root.position.x;
    const dz = camera.position.z - this.root.position.z;
    this.mesh.rotation.y = Math.atan2(dx, dz);
  }

  /** world placement */
  at(x, y = 0, z = 0) {
    this.root.position.set(x, y, z);
    return this;
  }
}
