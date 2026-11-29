# Picture timeline for "The $75 Vending Machine" (read-only mirror of web/story.js v2).
# Audio master: work/voice.wav = 147.346 s = 4420 frames @ 30 fps. All cue times derive from frames.
# v2: 60 shots — one per narrator clause (work/clauses.json, word-accurate).
import json
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
_GEN_FILE = os.path.join(ROOT, "work", "gen_story.json")

# ---------------------------------------------------------------- GEN mode
# Daily pipeline: when the director has emitted work/gen_story.json, the whole timeline
# (shots, sections, flash, length, music anchors) comes from it. Otherwise this module is
# the v2 hand-choreographed story's timeline (constants below).
if os.path.exists(_GEN_FILE):
    with open(_GEN_FILE, encoding="utf-8") as _fh:
        _G = json.load(_fh)
    FPS = int(_G.get("fps", 30))
    TOTAL_F = int(_G["total_f"])
    DUR = TOTAL_F / FPS
    N = int(round(max(DUR, float(_G.get("voice_total", DUR))) * 48000))
    SHOTS = {s["k"]: (s["a"], s["b"]) for s in _G["shots"]}
    FLASH = [int(_G["flash"])] if _G.get("flash") else []
    SECTIONS = [(n, float(a), float(e)) for (n, a, e) in _G["sections"]]
    MOTIF_AT = _G.get("motif_at", [])
    GLOCK_AT = [[float(t), ns] for (t, ns) in _G.get("glock_at", [])]
    MOTIF_VEL = [0.5, 0.42, 0.42, 0.46]
    fr = lambda f: f / FPS
else:
    FPS = 30
    TOTAL_F = 4420
    DUR = TOTAL_F / FPS  # 147.3333 s master grid; voice tail extends to 147.346 — mix pads to the longer
    N = int(round(max(DUR, 147.346) * 48000))

    # shot id -> (first frame, end frame)  [mirrors web/story.js SHOTS]
    _SHOT_RANGES = [
        ("N01", 0, 46), ("N02", 46, 96), ("N03", 96, 194), ("N04", 194, 214), ("N05", 214, 276),
        ("N06", 276, 348), ("N07", 348, 383), ("N08", 383, 419), ("N09", 419, 486), ("N10", 486, 530),
        ("N11", 530, 569), ("N12", 569, 655), ("N13", 655, 752), ("N14", 752, 819), ("N15", 819, 895),
        ("N16", 895, 925), ("N17", 925, 953), ("N18", 953, 1028), ("N19", 1028, 1105), ("N20", 1105, 1157),
        ("N21", 1157, 1182), ("N22", 1182, 1215), ("N23", 1215, 1334), ("N24", 1334, 1381), ("N25", 1381, 1479),
        ("N26", 1479, 1512), ("N27", 1512, 1550), ("N28", 1550, 1608), ("N29", 1608, 1668), ("N30", 1668, 1703),
        ("N31", 1703, 1781), ("N32", 1781, 1893), ("N33", 1893, 2019), ("N34", 2019, 2117), ("N35", 2117, 2181),
        ("N36", 2181, 2330), ("N37", 2344, 2431), ("N38", 2431, 2577), ("N39", 2577, 2635), ("N40", 2635, 2827),
        ("N41", 2841, 2883), ("N42", 2883, 2948), ("N43", 2948, 3023), ("N44", 3023, 3089), ("N45", 3089, 3167),
        ("N46", 3167, 3290), ("N47", 3290, 3417), ("N48", 3417, 3488), ("N49", 3488, 3551), ("N50", 3551, 3692),
        ("N51", 3692, 3752), ("N52", 3752, 3802), ("N53", 3802, 3856), ("N54", 3856, 3960), ("N55", 3960, 4037),
        ("N56", 4037, 4121), ("N57", 4121, 4199), ("N58", 4199, 4239), ("N59", 4239, 4271), ("N60", 4271, 4420),
    ]
    SHOTS = {sid: (a, b) for sid, a, b in _SHOT_RANGES}
    FLASH = [2344, 2841]  # white-flash transitions (into flashback, back out)

    # music sections (name, t0, t1) — aligned to clause-shot boundaries
    SECTIONS = [
        ("intro", 0.0, 6.467),          # N01-N03 garage hook
        ("setup", 6.467, 25.067),       # N04-N13 closing down / truck
        ("project", 25.067, 49.3),      # N14-N25 scrub / notes spill
        ("notes", 49.3, 70.567),        # N26-N34 reading / inserts
        ("hours", 70.567, 78.133),      # N35-N36 six straight hours
        ("flashback", 78.133, 94.7),    # N37-N40 break room tradition
        ("empty", 94.7, 109.667),       # N41-N46 owners / never emptied
        ("pensive", 109.667, 123.067),  # N47-N50 kept me up
        ("resolve", 123.067, 137.367),  # N51-N56 box / drove them back
        ("final", 137.367, 147.346),    # N57-N60 still sits in my garage
    ]

    fr = lambda f: f / FPS


def shot_t(i):
    sid, (a, b) = list(SHOTS.items())[i - 1]
    return fr(a), fr(b)


def shot_at(t):
    f = t * FPS
    for sid, (a, b) in SHOTS.items():
        if a <= f < b:
            return sid
    return "N60"


def phrases(path=None):
    path = path or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "work", "phrases.json")
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def clauses(path=None):
    path = path or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "work", "clauses.json")
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def speech_spans(merge=0.35, pad=0.06):
    """(start, end) voice-activity spans from phrases.json — the ducking key."""
    ph = phrases()["phrases"]
    spans = [[p["start"] - pad, p["end"] + pad] for p in ph]
    out = [spans[0][:]]
    for s, e in spans[1:]:
        if s - out[-1][1] < merge:
            out[-1][1] = e
        else:
            out.append([s, e])
    return out
