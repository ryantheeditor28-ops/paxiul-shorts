// Post stack: lens blur (DOF) + final grade / NEUTRAL tone map / white flash.
// DOF model: separable blur of the inked image at half res, composited by a circle-of-confusion
// factor from the depth buffer (focus = the shot's subject distance). Values follow the measured
// lensblur look: cInf 10-16 px at 1080-wide for close-ups, 0 for wides (set per shot by story).
// Final pass order matches the proven composer: colour -> NEUTRAL tone map -> grade -> sRGB,
// plus a white flash mix for time jumps.
import * as THREE from "three";

const BLUR_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 9-tap gaussian, radius in pixels of THIS target
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
uniform vec2 dir;      // (1,0) or (0,1)
uniform float radius;
varying vec2 vUv;
void main() {
  vec2 s = dir * texel * radius;
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
  c += (texture2D(tSrc, vUv + s * 1.3846).rgb + texture2D(tSrc, vUv - s * 1.3846).rgb) * 0.3162162;
  c += (texture2D(tSrc, vUv + s * 3.2307).rgb + texture2D(tSrc, vUv - s * 3.2307).rgb) * 0.0702702;
  gl_FragColor = vec4(c, 1.0);
}`;

const DOF_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor;   // sharp inked image
uniform sampler2D tBlur;    // blurred inked image
uniform sampler2D tDepth;   // main depth (viewZ source)
uniform float cNear;
uniform float cFar;
uniform float focus;        // focus distance (m)
uniform float maxCoc;       // max blur diameter in output px
uniform float strength;     // 0 = off
varying vec2 vUv;
void main() {
  vec4 sharp = texture2D(tColor, vUv);
  if (strength <= 0.0) { gl_FragColor = sharp; return; }
  float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, cNear, cFar);
  // coc ~ |1/z - 1/focus| scaled so an object at focus*0.55 or focus*2.2 is fully blurred
  float coc = abs(1.0 / max(z, 0.1) - 1.0 / max(focus, 0.1)) * focus;
  float a = smoothstep(0.06, 0.38, coc) * strength;
  vec3 blurred = texture2D(tBlur, vUv).rgb;
  gl_FragColor = vec4(mix(sharp.rgb, blurred, a), sharp.a);
}`;

// Final: NEUTRAL tone map (Khronos PBR Neutral, as in three r162) -> grade -> white flash -> sRGB out
const FINAL_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 texel;
uniform float exposure;
uniform float gradeKy[7];
uniform float gradeKm[7];
uniform vec3 gradeSat;      // x = shadows, y = mids, z = highlights
uniform vec3 gradeTintS;    // zero-luma RGB offsets (sRGB-encoded units)
uniform vec3 gradeTintM;
uniform vec3 gradeTintH;
uniform vec2 gradeVig;      // x = strength k, y = start radius r0
uniform float gradeAmount;
uniform float flash;        // white flash 0..1
varying vec2 vUv;

vec3 gradeEncode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 gradeDecode(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
float gradeHermite(float v, float x0, float x1, float y0, float y1, float m0, float m1) {
  float h = x1 - x0, t = (v - x0) / h, t2 = t * t, t3 = t2 * t;
  return (2.0 * t3 - 3.0 * t2 + 1.0) * y0 + (t3 - 2.0 * t2 + t) * h * m0 + (-2.0 * t3 + 3.0 * t2) * y1 + (t3 - t2) * h * m1;
}
float gradeCurve(float v) {
  v = clamp(v, 0.0, 1.0);
  if (v < 0.1)  return gradeHermite(v, 0.0, 0.1, gradeKy[0], gradeKy[1], gradeKm[0], gradeKm[1]);
  if (v < 0.25) return gradeHermite(v, 0.1, 0.25, gradeKy[1], gradeKy[2], gradeKm[1], gradeKm[2]);
  if (v < 0.5)  return gradeHermite(v, 0.25, 0.5, gradeKy[2], gradeKy[3], gradeKm[2], gradeKm[3]);
  if (v < 0.75) return gradeHermite(v, 0.5, 0.75, gradeKy[3], gradeKy[4], gradeKm[3], gradeKm[4]);
  if (v < 0.9)  return gradeHermite(v, 0.75, 0.9, gradeKy[4], gradeKy[5], gradeKm[4], gradeKm[5]);
  return gradeHermite(v, 0.9, 1.0, gradeKy[5], gradeKy[6], gradeKm[5], gradeKm[6]);
}
// Khronos PBR Neutral Tone Mapper
vec3 NeutralToneMapping(vec3 color) {
  float startCompression = 0.8 - 0.04;
  float desaturation = 0.15;
  color *= exposure;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, vec3(1.0), g);
}
void main() {
  vec3 c = NeutralToneMapping(texture2D(tSrc, vUv).rgb);
  // grade, applied in display space like the proven grade effect
  vec3 src = gradeEncode(c);
  vec3 g3 = vec3(gradeCurve(src.r), gradeCurve(src.g), gradeCurve(src.b));
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  float y = dot(g3, W);
  float wS = 1.0 - smoothstep(0.0, 0.55, y);
  float wH = smoothstep(0.45, 1.0, y);
  float wM = 1.0 - wS - wH;
  float s = gradeSat.y + (gradeSat.x - gradeSat.y) * wS + (gradeSat.z - gradeSat.y) * wH;
  g3 = vec3(y) + s * (g3 - vec3(y));
  g3 += wS * gradeTintS + wM * gradeTintM + wH * gradeTintH;
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p) * 0.70710678;
  g3 *= 1.0 - gradeVig.x * smoothstep(gradeVig.y, 1.0, r);
  g3 = clamp(g3, 0.0, 1.0);
  g3 = gradeDecode(mix(src, g3, gradeAmount));
  c = mix(g3, vec3(1.0), clamp(flash, 0.0, 1.0));   // white flash for time jumps
  // linear -> sRGB
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  gl_FragColor = vec4(c, 1.0);
}`;

const KX = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
function monoTangents(ky) {
  const n = KX.length, h = [], d = [], m = new Array(n).fill(0);
  for (let k = 0; k < n - 1; k++) { h.push(KX[k + 1] - KX[k]); d.push((ky[k + 1] - ky[k]) / h[k]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) { m[k] = 0; continue; }
    const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1];
    m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
  }
  return m;
}

const GRADES = {
  day: {
    ky: [0, 0.1, 0.28, 0.6, 0.835, 0.945, 1],
    sat: [1.0, 1.05, 1.0],
    tintS: [0.01, 0.002], tintM: [0, 0], tintH: [0.006, 0],
    vig: [0.12, 0.45],
  },
  golden: {
    ky: [0, 0.09, 0.245, 0.54, 0.8, 0.93, 1],
    sat: [1.0, 1.12, 1.15],
    tintS: [0.02, 0.002], tintM: [0, 0], tintH: [-0.012, 0.006],
    vig: [0.2, 0.4],
  },
};
const GRADE_STRENGTH = { day: 1, golden: 1 };

// (cb, cr) -> linear rgb offsets (same math as grade.js tintRGB)
const E_CB = [0.0, -0.18733, 1.8556], E_CR = [1.5748, -0.46813, 0.0];
const tintRGB = (cb, cr) => new THREE.Vector3(cb * E_CB[0] + cr * E_CR[0], cb * E_CB[1] + cr * E_CR[1], cb * E_CB[2] + cr * E_CR[2]);

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.light = "day";
    this._flash = 0;
    const mk = (opts) => new THREE.WebGLRenderTarget(1, 1, opts);
    this.halfA = mk({ type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.halfB = mk({ type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.fsScene = new THREE.Scene();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.fsScene.add(this.quad);
    const fs = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: BLUR_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.blurMat = fs(BLUR_FRAG, {
      tSrc: { value: null }, texel: { value: new THREE.Vector2() }, dir: { value: new THREE.Vector2(1, 0) }, radius: { value: 6 },
    });
    this.dofMat = fs(DOF_FRAG, {
      tColor: { value: null }, tBlur: { value: this.halfB.texture }, tDepth: { value: null },
      cNear: { value: 0.2 }, cFar: { value: 1500 }, focus: { value: 10 }, maxCoc: { value: 14 }, strength: { value: 0 },
    });
    const g = GRADES.day;
    this.finalMat = fs(FINAL_FRAG, {
      tSrc: { value: null }, texel: { value: new THREE.Vector2() }, exposure: { value: 1.0 },
      gradeKy: { value: g.ky }, gradeKm: { value: monoTangents(g.ky) },
      gradeSat: { value: new THREE.Vector3(...g.sat) },
      gradeTintS: { value: tintRGB(...g.tintS) }, gradeTintM: { value: tintRGB(...g.tintM) }, gradeTintH: { value: tintRGB(...g.tintH) },
      gradeVig: { value: new THREE.Vector2(...g.vig) }, gradeAmount: { value: 1 },
      flash: { value: 0 },
    });
  }

  setSize(w, h) {
    // blur at FULL res: avoids the half-res upsample ghosting on strong close-up blur
    this.halfA.setSize(w, h);
    this.halfB.setSize(w, h);
    this.blurMat.uniforms.texel.value.set(1 / w, 1 / h);
    this.finalMat.uniforms.texel.value.set(1 / w, 1 / h);
  }

  /** live grade switch per light preset */
  setLight(light) {
    if (this.light === light || !GRADES[light]) return;
    this.light = light;
    const g = GRADES[light];
    const u = this.finalMat.uniforms;
    u.gradeKy.value = g.ky;
    u.gradeKm.value = monoTangents(g.ky);
    u.gradeSat.value.set(...g.sat);
    u.gradeTintS.value.copy(tintRGB(...g.tintS));
    u.gradeTintM.value.copy(tintRGB(...g.tintM));
    u.gradeTintH.value.copy(tintRGB(...g.tintH));
    u.gradeVig.value.set(...g.vig);
    u.gradeAmount.value = GRADE_STRENGTH[light];
  }

  /** per-frame: render the inked buffer through DOF + final grade to the screen */
  render(renderer, inkedRT, dof = {}) {
    const { focus = 10, strength = 0, maxCoc = 14, flash = 0 } = dof;
    // 1) blur (only when DOF is active)
    if (strength > 0) {
      this.blurMat.uniforms.tSrc.value = inkedRT.texture;
      this.blurMat.uniforms.dir.value.set(1, 0);
      this.blurMat.uniforms.radius.value = Math.min(12, 4 + maxCoc * 0.5);
      this.quad.material = this.blurMat;
      renderer.setRenderTarget(this.halfA);
      renderer.render(this.fsScene, this.fsCam);
      this.blurMat.uniforms.tSrc.value = this.halfA.texture;
      this.blurMat.uniforms.dir.value.set(0, 1);
      this.quad.material = this.blurMat;
      renderer.setRenderTarget(this.halfB);
      renderer.render(this.fsScene, this.fsCam);
    }
    // 2) DOF composite: inked + blur -> halfA (reuse as scratch)
    this.dofMat.uniforms.tColor.value = inkedRT.texture;
    this.dofMat.uniforms.tDepth.value = inkedRT.depthTexture;
    this.dofMat.uniforms.cNear.value = this.camera.near;
    this.dofMat.uniforms.cFar.value = this.camera.far;
    this.dofMat.uniforms.focus.value = focus;
    this.dofMat.uniforms.maxCoc.value = maxCoc;
    this.dofMat.uniforms.strength.value = strength;
    this.quad.material = this.dofMat;
    renderer.setRenderTarget(this.halfA);
    renderer.render(this.fsScene, this.fsCam);
    // 3) final grade to screen
    this.finalMat.uniforms.tSrc.value = this.halfA.texture;
    this.finalMat.uniforms.exposure.value = this.renderer.toneMappingExposure;
    this.finalMat.uniforms.flash.value = flash;
    this.quad.material = this.finalMat;
    renderer.setRenderTarget(null);
    renderer.render(this.fsScene, this.fsCam);
  }
}
