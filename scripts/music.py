# Original score for "The $75 Vending Machine" — warm nostalgic bed, C major, 66 bpm.
# Layers: soft pad (chords), plucked-string arpeggio (weekend-project bounce), music-box tine
# (the 5-note "notes" motif — the story's signature), glockenspiel sparkles (reveals), vibraphone
# (flashback warmth). Sections follow the picture timeline; per-section loudness is set in mix.py
# by measuring voice vs music per section — here only composition balance matters.
import os

import numpy as np

import instruments as I
from dsp import SR, dbg, fades, pan, place, rng, write_wav
import timeline as T

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "work", "music.wav")

BPM = 66.0
BEAT = 60.0 / BPM          # 0.9091 s
CHORD_T = 2 * BEAT         # one chord per 2 beats = 1.8182 s
EIGHTH = BEAT / 2

N = T.N
R = rng(75)
_r = lambda: rng(int(R.integers(1 << 30)))

# chords: pad triad (mid) + arpeggio set (mid) — kept low and warm
CH = {
    "C":   dict(pad=[48, 52, 55], arp=[48, 55, 60, 64]),
    "G/B": dict(pad=[47, 50, 55], arp=[47, 55, 59, 62]),
    "Am":  dict(pad=[45, 48, 52], arp=[45, 52, 57, 60]),
    "F":   dict(pad=[41, 45, 48], arp=[41, 48, 53, 57]),
    "G":   dict(pad=[43, 47, 50], arp=[43, 50, 55, 59]),
    "Em":  dict(pad=[40, 43, 47], arp=[40, 47, 52, 55]),
    "Dm":  dict(pad=[38, 41, 45], arp=[38, 45, 50, 53]),
}
F = I.m2f

PROG = {
    "intro":     ["C", "F"],
    "setup":     ["C", "G/B", "Am", "F"],
    "project":   ["Am", "F", "C", "G"],
    "notes":     ["Am", "F", "C", "G"],
    "hours":     ["F", "G", "Am", "F"],
    "flashback": ["F", "G", "C", "Am"],
    "empty":     ["Am", "Em", "F", "C"],
    "pensive":   ["F", "C", "Dm", "Am"],
    "resolve":   ["C", "F", "G", "C"],
    "final":     ["F", "G", "C"],
}
PLUCK_SECTIONS = {"setup": 0.50, "project": 0.55, "hours": 0.50, "flashback": 0.50,
                  "pensive": 0.35, "resolve": 0.52, "final": 0.42}
ARP_PATTERN = [0, 2, 1, 3, 2, 1]           # six eighths per 2-beat chord slot
ARP_VEL = [1.0, 0.62, 0.78, 0.62, 0.85, 0.6]

# the 5-note music-box motif (E-D-C-G-A, falling then lifting) — the notes' theme
MOTIF = [(0.0, 0.34, 76), (0.38, 0.34, 74), (0.76, 0.52, 72), (1.38, 0.66, 67), (2.06, 1.05, 69)]
MOTIF_AT = [0.25, 58.35, 62.65, 66.55, 138.1, 141.9]
MOTIF_VEL = [0.5, 0.42, 0.42, 0.46, 0.5, 0.44]
# glockenspiel sparkles on the reveals (first note slides out; notes cascade)
GLOCK_AT = [(41.38, [(0.0, 84, 0.5), (0.22, 88, 0.42), (0.5, 91, 0.3)]),
            (46.05, [(0.0, 88, 0.42), (0.18, 91, 0.34), (0.42, 96, 0.26)])]

# GEN mode: the director's timeline provides its own anchors (work/gen_story.json).
# The v2 story's hand-placed anchors above remain the default otherwise.
MOTIF_AT = getattr(T, "MOTIF_AT", MOTIF_AT)
MOTIF_VEL = getattr(T, "MOTIF_VEL", MOTIF_VEL)
GLOCK_AT = getattr(T, "GLOCK_AT", GLOCK_AT)


class Band:
    def __init__(self):
        self.tr = {}

    def track(self, name):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
        return self.tr[name]

    def add(self, name, x, t, p=0.0, g=1.0):
        place(self.track(name), pan(x, p) if np.ndim(x) == 1 else x, t, g)


def build():
    b = Band()
    # ---- pads + arpeggios, per section on a global 2-beat grid
    for name, a, e in T.SECTIONS:
        prog = PROG[name]
        t = a
        k = 0
        while t < e - 0.05:
            end = min(t + CHORD_T, e)
            dur = end - t - 0.04
            c = CH[prog[k % len(prog)]]
            if dur > 0.4:
                b.add("pad", I.pad([F(m) for m in c["pad"]], dur, vel=0.34, r=_r(), att=0.9, rel=1.3), t)
            if name in PLUCK_SECTIONS:
                v0 = PLUCK_SECTIONS[name]
                for i, idx in enumerate(ARP_PATTERN):
                    te = t + i * EIGHTH
                    if te >= end - 0.08:
                        break
                    if name == "pensive" and i % 3 != 0:   # pensive: only downbeats
                        continue
                    m = c["arp"][idx]
                    p = 0.22 * ((k + i) % 2 * 2 - 1)       # gentle alternation
                    b.add("plk", I.pluck(F(m), vel=v0 * ARP_VEL[i], r=_r(), dur=0.85, bright=0.35), te, p)
            k += 1
            t += CHORD_T
    # ---- vibraphone chord tones in the flashback (warm memory colour)
    a, e = dict((s[0], (s[1], s[2])) for s in T.SECTIONS)["flashback"]
    t = a
    k = 0
    while t < e - 0.05:
        c = CH[PROG["flashback"][k % 4]]
        for j, m in enumerate((c["pad"][0] + 12, c["pad"][2] + 12)):
            b.add("vib", I.vibes(F(m), vel=0.28, r=_r(), dur=1.5, damp=1.2), t + 0.02 * j, 0.15 * (1 if j else -1))
        t += CHORD_T
        k += 1
    # ---- music-box motif (the signature)
    for t0, v0 in zip(MOTIF_AT, MOTIF_VEL):
        for dt, d, m in MOTIF:
            if t0 + dt < N / SR - 0.5:
                b.add("box", I.musicbox(F(m), vel=v0, r=_r(), dur=min(d + 0.4, 1.6)), t0 + dt, -0.15)
    # ---- glockenspiel sparkles
    for t0, notes in GLOCK_AT:
        for dt, m, v0 in notes:
            b.add("glk", I.glock(F(m), vel=v0, r=_r(), dur=1.4), t0 + dt, 0.2)
    # ---- sum with static composition balance
    mix = np.zeros((2, N))
    for name, g in [("pad", 1.0), ("plk", 1.0), ("vib", 0.9), ("box", 1.0), ("glk", 0.8)]:
        mix += b.track(name) * g
    mix = fades(mix, 0.8, 2.8)
    return mix


if __name__ == "__main__":
    import time
    t0 = time.time()
    m = build()
    write_wav(OUT, m, 24)
    print(f"music: {m.shape[1] / SR:.2f}s -> {OUT}  ({time.time() - t0:.1f}s)")
