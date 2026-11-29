// Motion helpers for story code: camera keys, walk cycles, idle life, blinks, anticipation.
// Rules these support (from the style guide):
//  - characters ALWAYS face their movement direction (facing sign == velocity sign)
//  - walk() drives the leg phase -> step must be wired into the draw opts (zero step = gliding)
//  - every on-screen character gets idle() + blinkAt() every frame (never frozen > 4 frames)
//  - every hold creeps: camera is never static (camFromKeys adds a creep push-in during holds)
export const FPS = 30;

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smootherstep = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
export const ease = smootherstep; // alias used by story code
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeIn = (t) => Math.pow(clamp(t, 0, 1), 3);

/** deterministic per-seed random in [0,1) */
export const rnd = (seed, k = 0) => {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------------------------------------------------------------- camera keys
// keys: [{ f, pos:[x,y,z], look:[x,y,z], fov, roll (deg, optional), cut (bool: hard cut at this key),
//         glide (frames to glide INTO this key from the previous, default 24), creep (fraction/f) }]
/** Builds camAt(f) -> { pos:{x,y,z}, look:{x,y,z}, fov, roll } with smootherstep glides between
 *  keys, hard cuts on `cut`, and a slow creep push-in during every hold (camera never static). */
export function camFromKeys(keys) {
  return function camAt(f) {
    let i = 0;
    while (i < keys.length - 1 && f >= keys[i + 1].f) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
    let pos, look, fov = a.fov ?? 40, roll = a.roll ?? 0;
    if (i === keys.length - 1 || b.cut) {
      // hold on key `a` until the next cut: creep push-in toward the look target (0.15-0.35 %/f)
      const k = (a.creep ?? 0.002) * (f - a.f);
      pos = {
        x: lerp(a.pos[0], a.look[0], k),
        y: lerp(a.pos[1], a.look[1], k),
        z: lerp(a.pos[2], a.look[2], k),
      };
      look = { x: a.look[0], y: a.look[1], z: a.look[2] };
    } else {
      const glide = b.glide ?? 24;
      const t = smootherstep((f - (b.f - glide)) / glide);
      pos = {
        x: lerp(a.pos[0], b.pos[0], t),
        y: lerp(a.pos[1], b.pos[1], t),
        z: lerp(a.pos[2], b.pos[2], t),
      };
      look = {
        x: lerp(a.look[0], b.look[0], t),
        y: lerp(a.look[1], b.look[1], t),
        z: lerp(a.look[2], b.look[2], t),
      };
      fov = lerp(a.fov ?? 40, b.fov ?? 40, t);
      roll = lerp(a.roll ?? 0, b.roll ?? 0, t);
    }
    return { pos, look, fov, roll };
  };
}

// ---------------------------------------------------------------- walk / idle / blink
/** Walk cycle. Returns the phase (0..1, wraps) for the draw call's `step`/`phase` opt, plus the
 *  per-frame travelled fraction. f0 = start frame, speed = m/s, stride = stride length (m).
 *  Usage: const { phase, move } = walk(f, f0, 1.2, 0.8); actor.position += dir * move; */
export function walk(f, f0, speed, stride = 0.8) {
  if (f < f0) return { phase: 0, move: 0, active: false };
  const cyclesPerSec = speed / (2 * stride); // two steps per cycle
  const t = (f - f0) / FPS;
  const phase = (t * cyclesPerSec) % 1;
  const move = (speed * 1) / FPS; // metres this frame
  return { phase, move, active: true };
}

/** Idle life: breathing bob (m) + small sway (rad). Apply to every character every frame. */
export function idle(f, seed = 1) {
  const bob = Math.sin(f * 2 * Math.PI / FPS * 0.55 + seed * 7) * 0.006;   // ~0.55 Hz breath
  const sway = Math.sin(f * 2 * Math.PI / FPS * 0.23 + seed * 3) * 0.012;  // gentle weight shift
  return { bob, sway };
}

/** Natural blinks: true for a 4-frame window, every 0.5-2.3 s (seeded per character). */
export function blinkAt(f, seed = 1) {
  const period = 0.5 + rnd(seed, 11) * 1.8; // seconds
  const t = f / FPS + rnd(seed, 5) * period;
  const ph = t % period;
  return ph < 4 / FPS;
}

// ---------------------------------------------------------------- anticipation / impacts
/** Wind-up -> snap -> overshoot -> settle, as a 0..1 progress curve for a big action starting at f0.
 *  anticipate = frames of wind-up, dur = frames of the move, over = overshoot fraction. */
export function anticip(f, f0, dur, anticipate = 8, over = 0.12) {
  if (f < f0) return { p: 0, wind: 0 };
  const w = clamp((f - f0) / Math.max(1, anticipate), 0, 1);
  const t = clamp((f - f0 - anticipate) / Math.max(1, dur), 0, 1);
  const e = smootherstep(t);
  const back = Math.sin(t * Math.PI) * over * (1 - t); // overshoot hump
  return { p: e + back * 0.2, wind: w, snap: t };
}

/** Impact shake: decaying flip-sign jitter over 7 frames (flip kicks). Returns [dx, dy] in metres. */
export function kick(f, f0, amp = 0.05) {
  const t = f - f0;
  if (t < 0 || t > 7) return [0, 0];
  const decay = Math.pow(1 - t / 8, 2);
  return [((t % 2) * 2 - 1) * amp * decay, (((t + 1) % 2) * 2 - 1) * amp * 0.6 * decay];
}

/** White flash envelope for a time jump at frame fAt (6 frames, peaks at frame 1). */
export function flashAt(f, fAt) {
  const t = f - fAt;
  if (t < 0 || t > 6) return 0;
  return t === 0 ? 0.4 : Math.max(0, 1 - t / 5);
}
