# Synthesized SFX stem for "The $75 Vending Machine" (all own modal/noise synthesis, numpy only).
# Every cue is frame-locked to the picture (times = frame / 30 via timeline.fr). Custom instruments:
# machine hum (uneven, stuttering), metal rattle (shake-kick), truck thunk, scrub swish, screwdriver
# scritch+clunk, paper slides/flicks/cascades, flashback whoosh+chime, cardboard box creak/scrape,
# wood taps, metal pat. One stereo stem, levels set relative here; mix.py sets the stem gain.
import os

import numpy as np

from dsp import (SR, TAU, bp, dbg, fades, hp, lp, modal, pan, peq, place, ramp, reson,
                 rng, smooth_noise, st, tt, write_wav)
import timeline as T

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "work", "sfx.wav")

N = T.N
R = rng(1975)
_r = lambda: rng(int(R.integers(1 << 30)))

fr = T.fr

GEN = os.path.exists(os.path.join(ROOT, "work", "gen_story.json"))


# ---------------------------------------------------------------- instruments
def hum(dur, vel=0.3, uneven=1.0, stutter=None):
    """old vending-machine compressor hum: 118 Hz + 236 Hz + filtered buzz, slow wobble;
    stutter = (t, dur, depth) — a hitch in the motor at that moment"""
    r = _r()
    n = int(dur * SR)
    t = np.arange(n) / SR
    wob = 1 - uneven * 0.35 * (0.5 + 0.5 * np.sin(TAU * 0.7 * t + r.uniform(0, TAU)))
    wob *= 1 - uneven * 0.2 * smooth_noise(n, r, 1.6)
    y = (np.sin(TAU * 118 * t) + 0.38 * np.sin(TAU * 236.5 * t + 0.7)
         + 0.12 * np.sin(TAU * 355 * t + 1.9))
    y = y * wob + 0.05 * bp(r.standard_normal(n), 250, 900, 1) * wob
    if stutter:
        t0, sd, depth = stutter
        k0, k1 = int(t0 * SR), int((t0 + sd) * SR)
        y[k0:k1] *= 1 - depth * np.sin(np.pi * np.linspace(0, 1, max(1, k1 - k0))) ** 0.7
    return fades(y * vel, 0.2, 0.35)


def rattle(vel=0.8):
    """metal cabinet shake: inharmonic sheet-metal modes + band noise burst + low body"""
    r = _r()
    dur = 0.55
    t = tt(dur)
    modes = [(318, 1.0, 0.075), (412, 0.8, 0.06), (594, 0.7, 0.05), (738, 0.55, 0.04),
             (836, 0.45, 0.035), (1054, 0.3, 0.025)]
    y = modal(dur, modes, r, glide=0.04 * vel, glide_tau=0.05)
    y += bp(r.standard_normal(len(t)), 450, 3200, 1) * np.exp(-t / 0.045) * 0.5
    y += 0.5 * np.sin(TAU * (92 * (1 + 0.3 * np.exp(-t / 0.02))) * t) * np.exp(-t / 0.09)
    return fades(y * vel, 0.0004, 0.03)


def thunk(vel=1.0):
    """heavy object landing in a truck bed: pitch-dropping thump + wood ring"""
    r = _r()
    dur = 0.5
    t = tt(dur)
    f = 120 * (1 + 0.9 * np.exp(-t / 0.018))
    y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.09)
    y += modal(dur, [(165, 0.5, 0.05), (247, 0.3, 0.035)], r) * np.exp(-t / 0.05)
    y += lp(r.standard_normal(len(t)), 900) * np.exp(-t / 0.012) * 0.7
    return fades(y * vel, 0.0003, 0.02)


def creak(vel=0.5, dur=0.55):
    """cardboard/wood creak: slow resonant noise with sticky-slip AM"""
    r = _r()
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = bp(r.standard_normal(n), 180, 700, 1)
    slip = 0.5 + 0.5 * np.sin(TAU * 9 * t + r.uniform(0, TAU)) * np.exp(-t / 0.4)
    y = nz * (0.35 + 0.65 * slip) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.6
    return fades(y * vel, 0.02, 0.06)


def scrape(vel=0.5, dur=0.5):
    """cardboard sliding on concrete"""
    r = _r()
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = bp(r.standard_normal(n), 300, 1800, 1) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4
    y += hp(r.standard_normal(n), 2500) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2 * 0.12
    return fades(y * vel, 0.01, 0.05)


def scrub(vel=0.4, bright=1.0):
    """one scrub stroke: rough noise swish"""
    r = _r()
    dur = 0.3
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = bp(r.standard_normal(n), 500 * bright, 2600 * bright, 1)
    y *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.6
    return fades(y * vel, 0.004, 0.03)


def scritch(vel=0.8):
    """screwdriver prying metal: three resonant scrapes + final clunk"""
    r = _r()
    y = []
    for k in range(3):
        n = int(0.09 * SR)
        t = np.arange(n) / SR
        seg = reson(r.standard_normal(n), 1350 + 260 * k, 14) * np.sin(np.pi * t / 0.09)
        seg += reson(r.standard_normal(n), 2700 + 300 * k, 20) * np.sin(np.pi * t / 0.09) * 0.4
        y.append(seg)
        y.append(np.zeros(int(0.045 * SR)))
    cl = modal(0.35, [(372, 0.9, 0.05), (548, 0.6, 0.04), (868, 0.4, 0.03)], r)
    t = tt(0.35)
    cl += hp(r.standard_normal(len(t)), 2000) * np.exp(-t / 0.004) * 0.5
    y.append(cl)
    y = np.concatenate(y)
    return fades(y * vel, 0.0003, 0.02)


def paperslide(vel=0.6, dur=0.32, crackles=3):
    """paper sliding: filtered sweep + tiny crackle grains"""
    r = _r()
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = bp(r.standard_normal(n), 1100, 5200, 1) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.3
    for _ in range(crackles):
        k = int(r.uniform(0.1, 0.9) * n)
        m = int(0.006 * SR)
        y[k:k + m] += hp(r.standard_normal(m), 3500) * r.uniform(0.5, 1.0)
    return fades(y * vel, 0.004, 0.02)


def flick(vel=0.5):
    return paperslide(vel, dur=0.14, crackles=2)


def flutter(vel=0.35):
    """paper corner trembling in the slot breeze"""
    r = _r()
    y = [flick(vel * r.uniform(0.6, 1.0))]
    for _ in range(2):
        y.append(np.zeros(int(0.07 * SR)))
        y.append(flick(vel * r.uniform(0.5, 0.9)))
    return np.concatenate(y)


def whoosh(vel=0.8, dur=0.85, up=True):
    """airborne transition: noise through a rising (or falling) band sweep"""
    r = _r()
    n = int(dur * SR)
    t = np.arange(n) / SR
    segs = 14
    y = np.zeros(n)
    centers = np.exp(np.linspace(np.log(280), np.log(3400), segs))
    if not up:
        centers = centers[::-1]
    for i, c in enumerate(centers):
        a, b = int(i * n / segs * 0.9), min(n, int((i + 2.2) * n / segs * 0.9))
        if b <= a:
            continue
        seg = bp(r.standard_normal(b - a), c * 0.55, min(c * 1.9, 15000), 1)
        w = np.hanning(b - a)
        y[a:b] += seg * w
    y *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.1
    return fades(y * vel, 0.01, 0.12)


def chime(vel=0.45):
    """memory chime: soft bell partials with a long, warm tail"""
    r = _r()
    dur = 2.6
    y = modal(dur, [(880, 1.0, 1.1), (1318, 0.4, 0.7), (1760, 0.22, 0.45), (2637, 0.1, 0.25)], r)
    t = tt(dur)
    y *= 1 - 0.35 * np.exp(-t / 0.4) * np.sin(TAU * 5.2 * t)
    return fades(y * vel, 0.002, 0.5)


def woodtap(vel=0.6):
    r = _r()
    dur = 0.3
    y = modal(dur, [(186, 1.0, 0.05), (262, 0.6, 0.038), (371, 0.35, 0.028)], r)
    t = tt(dur)
    y += lp(r.standard_normal(len(t)), 1400) * np.exp(-t / 0.005) * 0.5
    return fades(y * vel, 0.0002, 0.02)


def metaltap(vel=0.55):
    """a gentle pat on the machine"""
    r = _r()
    dur = 0.45
    y = modal(dur, [(608, 1.0, 0.1), (924, 0.5, 0.06), (1391, 0.28, 0.04)], r)
    t = tt(dur)
    y += hp(r.standard_normal(len(t)), 2200) * np.exp(-t / 0.003) * 0.3
    return fades(y * vel, 0.0002, 0.03)


def shuffle(vel=0.55):
    r = _r()
    y = [paperslide(vel * r.uniform(0.7, 1.0), dur=r.uniform(0.2, 0.4))]
    for _ in range(2):
        y.append(np.zeros(int(0.05 * SR)))
        y.append(paperslide(vel * r.uniform(0.6, 0.95), dur=r.uniform(0.15, 0.3)))
    return np.concatenate(y)


def tick(vel=0.3):
    return flick(vel)


# ---------------------------------------------------------------- cue sheet
def cues_gen():
    """GEN daily pipeline: generic cue sheet - flash whoosh/chime, subtle section
    transitions, deterministic small prop accents from the shot grid."""
    C = []
    add = lambda t, x, p=0.0, g=1.0: C.append((t, x, p, g))
    for fl in T.FLASH:
        add(fr(fl), whoosh(0.75, dur=0.9), 0.0, 1.0)
        add(fr(fl) + 0.12, chime(0.5), 0.0, 1.0)
    for i, (name, t0, t1) in enumerate(T.SECTIONS[1:], 1):
        if i % 2 == 0:
            up = i % 4 < 2
            add(max(t0 - 0.35, 0.0), whoosh(0.2, dur=0.6, up=up), 0.3 * (1 if up else -1), 0.65)
    rr = rng(4242)
    accents = (paperslide, flick, tick)
    for k, (sid, (a, b)) in enumerate(T.SHOTS.items()):
        if 40 < b - a < 95 and rr.uniform(0, 1) < 0.32:
            add(fr(a + 6), accents[k % 3](0.3 + 0.12 * rr.uniform(0, 1)), 0.25 - 0.5 * (k % 2), 0.85)
    return C


def hum_beds_gen():
    """soft room-tone beds in interior/memory sections + the final return"""
    out = []
    for name, t0, t1 in T.SECTIONS:
        if name in ("notes", "flashback", "pensive", "final"):
            out.append((t0 + 0.5, min(t1, t0 + 26), 0.09, None))
    return out


# v2: every cue re-anchored to word-accurate clause frames (work/clauses.json).
def cues():
    if GEN:
        return cues_gen()
    C = []
    add = lambda t, x, p=0.0, g=1.0: C.append((t, x, p, g))
    # N01 — the $75 AS-IS tag settles (very soft, machine right of centre)
    add(fr(6), flick(0.4), -0.15, 0.8)
    # N09 — the shake-kick lands on the spoken word "hummed" (f423-465)
    add(fr(427), rattle(0.95), 0.05, 1.0)
    # N13 — machine lands in the truck bed (push ends f744)
    add(fr(740) - 0.06, thunk(1.0), -0.05, 1.0)
    add(fr(740) + 0.05, rattle(0.5), -0.05, 0.7)
    add(fr(740) + 0.16, creak(0.45), -0.05, 0.8)
    # N14 — scrubbing through the shot (camera arcs)
    t0, t1 = fr(756), fr(818)
    k = 0
    while t0 + k * 0.58 < t1:
        u = k / max(1, int((t1 - t0) / 0.58))
        add(t0 + k * 0.58, scrub(0.34 + 0.05 * np.sin(k * 1.7), bright=1.0 + 0.15 * (k % 3)),
            0.35 - 0.7 * u, 1.0)
        k += 1
    # N16 / N17 / N18 — wiggle (f899-915) / tap (f929-944) / screwdriver (f957-1014)
    add(fr(901), rattle(0.55), 0.0, 0.9)
    add(fr(931), rattle(0.62), 0.0, 0.9)
    add(fr(1000), scritch(0.85), 0.0, 1.0)
    # N19 — something slides out (f1032-1095)
    add(fr(1040), paperslide(0.6, dur=0.22), 0.0, 0.9)
    add(fr(1052), flick(0.5), 0.0, 0.9)
    # N20 — the first note lands (f1109-1142, kick at 1130)
    add(fr(1129), flick(0.45), 0.0, 0.9)
    # N22 — then dozens
    for k in range(3):
        add(fr(1188) + k * 0.09, flick(0.5 - 0.03 * k), 0.25 - 0.5 * (k % 2), 0.9)
    # N23 — then hundreds: cascade + camera pull-back
    add(fr(1223), whoosh(0.35, dur=0.7), 0.0, 0.8)
    for k in range(7):
        add(fr(1227) + k * 0.13 + R.uniform(0, 0.04), flick(0.5 - 0.03 * k), 0.25 - 0.5 * (k % 2), 0.9)
    # N24 — folded tight: pick up at the bench
    add(fr(1340), flick(0.5), -0.1, 0.9)
    # N28 / N29 — dated + oldest note CUs
    add(fr(1556), tick(0.32), 0.0, 0.8)
    add(fr(1614), tick(0.36), 0.0, 0.85)
    # N30 / N31 — note swap on the bench
    add(fr(1674), paperslide(0.55, dur=0.24), -0.2, 0.9)
    add(fr(1711), paperslide(0.55, dur=0.24), 0.2, 0.9)
    # N32-34 — the three full-frame note inserts: a soft paper tick as each settles
    add(fr(1787), tick(0.32), 0.0, 0.8)
    add(fr(1899), tick(0.32), 0.0, 0.8)
    add(fr(2025), tick(0.36), 0.0, 0.85)
    # N37 — white flash into the flashback, then Mara slips a note into the slot (f2445)
    add(fr(2344), whoosh(0.75, dur=0.9), 0.0, 1.0)
    add(fr(2344) + 0.12, chime(0.5), 0.0, 1.0)
    add(fr(2447), paperslide(0.6, dur=0.26), 0.25, 1.0)
    # N39 — coworkers join
    add(fr(2592), paperslide(0.55, dur=0.26), -0.3, 1.0)
    # N40 — the tradition cycles (three soft slips, years passing)
    for k, f in enumerate((2645, 2703, 2761)):
        add(fr(f), paperslide(0.45, dur=0.24), 0.3 - 0.6 * (k % 2), 0.95)
    # N41 — flash back out; N42 — Gus carries a box past the door
    add(fr(2841), whoosh(0.6, dur=0.6, up=False), 0.0, 1.0)
    add(fr(2892), scrape(0.5), -0.2, 0.9)
    add(fr(2900), creak(0.4), -0.2, 0.8)
    # N43 — Mara drags the suitcase away
    add(fr(2956), scrape(0.35), 0.15, 0.8)
    add(fr(2985), scrape(0.3), 0.2, 0.7)
    # N45 — empty break room: one note corner trembles out of the slot
    add(fr(3095), flutter(0.32), 0.05, 0.9)
    # N48 / N49 — floor notes, the two questions
    add(fr(3423), paperslide(0.4, dur=0.3), -0.25, 0.9)
    add(fr(3494), paperslide(0.4, dur=0.3), 0.25, 0.9)
    # N52 — wooden box: open creak; N53 — notes rowed in by year
    add(fr(3758), creak(0.5), -0.1, 1.0)
    t0 = fr(3808)
    k = 0
    while t0 + k * 0.35 < fr(3850):
        add(t0 + k * 0.35, flick(0.38 - 0.008 * k) + 0, 0.3 * ((k % 2) * 2 - 1) * (1 - k / 22), 0.95)
        k += 1
    # N54 — handoff: box picked up, set between them
    add(fr(3862), shuffle(0.55), 0.05, 1.0)
    add(fr(3922), woodtap(0.5), 0.0, 1.0)
    # N55 — Gus picks up a note and reads
    add(fr(3968), flick(0.5), 0.0, 0.9)
    # N57 — narrator pats the machine; the old hum returns, softer
    add(fr(4132), metaltap(0.55), 0.1, 1.0)
    add(fr(4136), metaltap(0.35), 0.1, 0.8)
    # N58 — a weak sputter
    add(fr(4205), rattle(0.3), 0.0, 0.7)
    return C


def hum_beds():
    """(t0, t1, vel, stutter) — the machine is alive in three places"""
    if GEN:
        return hum_beds_gen()
    out = []
    out.append((fr(423), fr(560), 0.30, (fr(427) - fr(423) + 0.02, 0.14, 0.85)))   # N09-N11 hums + hitch
    out.append((fr(3290), fr(3440), 0.16, None))                                   # N47 evening sit
    out.append((fr(4121), fr(4400), 0.18, (0.9, 0.1, 0.5)))                        # N57+ final
    return out


def build():
    buf = np.zeros((2, N))
    for t, x, p, g in cues():
        if t >= N / SR:
            continue
        place(buf, pan(x, p), t, g)
    for t0, t1, vel, stutter in hum_beds():
        d = t1 - t0
        x = hum(d, vel=vel, uneven=1.0, stutter=stutter)
        place(buf, x, t0)
    return fades(buf, 0.3, 0.8)


if __name__ == "__main__":
    import time
    t0 = time.time()
    s = build()
    write_wav(OUT, s, 24)
    print(f"sfx: {s.shape[1] / SR:.2f}s, {len(cues())} cues -> {OUT}  ({time.time() - t0:.1f}s)")
