# GEN director: turns the clause map (work/clauses.json) into a complete auto-choreographed
# shot plan for web/story_gen.js. One shot per narrator clause (the proven v2 rhythm).
# Outputs:
#   work/gen_story.json  - python-side truth (total frames, sections, flash, shots) -> timeline.py
#   web/gen_data.js      - js-side truth (shots with cameras/cast/sets, light plan, palette)
# Deterministic per slug: same story -> same film.
import hashlib
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FPS = 30

# narrative arc: 10 music sections mapped to proportional story positions
ARC = [
    ("intro", 0.07), ("setup", 0.15), ("project", 0.13), ("notes", 0.10), ("hours", 0.06),
    ("flashback", 0.11), ("empty", 0.10), ("pensive", 0.08), ("resolve", 0.11), ("final", 0.09),
]

# set per section (w = workshop/garage, s = street/exterior, r = room/interior)
SECTION_SET = {
    "intro": "w", "setup": "s", "project": "w", "notes": "r", "hours": "w",
    "flashback": "r", "empty": "s", "pensive": "w", "resolve": "s", "final": "w",
}
GOLDEN_SECTIONS = {"flashback", "final"}

# subject anchors per set (world coords); narrator stands near the first
ANCHORS = {
    "w": {"bench": [3.2, 1.0, -3.85], "center": [0.25, 1.15, -2.95], "wall": [-0.9, 1.25, -4.6]},
    "s": {"door": [58.2, 1.3, -3.2], "sign": [58.4, 3.3, -3.4], "walk": [59.7, 1.15, -1.7]},
    "r": {"table": [-56.6, 1.05, -1.9], "wall": [-60.0, 1.3, -4.5], "corner": [-58.1, 1.1, -3.4]},
}
NARRATOR_AT = {"w": "center", "s": "walk", "r": "table"}
EXTRA = {"gus": 0.62, "mara": -0.66, "cow1": 0.66, "cow2": -0.7, "kid": 0.5}

CAM_KINDS = ["holdWide", "holdMed", "holdCU", "lowCU", "twoShot", "pushIn", "pullOut", "drift", "descend", "overhead"]
DOF = {
    "holdWide": [0.45, 9], "holdMed": [0.6, 10.5], "holdCU": [0.78, 12.5], "lowCU": [0.8, 13],
    "twoShot": [0.5, 9.5], "pushIn": [0.65, 11], "pullOut": [0.55, 10], "drift": [0.6, 10.5],
    "descend": [0.5, 9.5], "overhead": [0.55, 10],
}
MOVES = {"pushIn", "pullOut", "drift", "descend", "overhead"}


def slug_of(text):
    h = hashlib.sha1(text.encode("utf-8")).hexdigest()[:10]
    return h


class Rng:
    """deterministic rng so a story always renders the same film"""

    def __init__(self, seed):
        self.s = int(seed, 16) & 0x7FFFFFFF

    def next(self):
        self.s = (self.s * 1103515245 + 12345) & 0x7FFFFFFF
        return self.s / 0x7FFFFFFF

    def pick(self, seq):
        return seq[int(self.next() * len(seq)) % len(seq)]


def build_sections(clauses, total_f):
    """map the 10 arc sections onto clause indices (boundary snapped to a clause start)."""
    n = len(clauses)
    pos = 0.0
    starts = [0]
    for name, frac in ARC[:-1]:
        pos += frac
        starts.append(min(n - 1, max(starts[-1] + 1, round(pos * n))))
    secs = []
    for i, (name, _) in enumerate(ARC):
        c0 = clauses[starts[i]]
        t0 = c0["start"]
        t1 = clauses[starts[i + 1]]["start"] if i + 1 < len(starts) else clauses[-1]["end"] + 0.55
        secs.append((name, round(t0, 3), round(t1, 3)))
    # last section must end on the film's total
    secs[-1] = (secs[-1][0], secs[-1][1], round(total_f / FPS, 3))
    # every clause belongs to the section whose start index it falls after
    sec_of_clause = {}
    for i in range(n):
        k = 0
        while k + 1 < len(starts) and i >= starts[k + 1]:
            k += 1
        sec_of_clause[i] = ARC[k][0]
    return starts, secs, sec_of_clause


def pick_cam(i, n, dur, rng, prev):
    """camera rhythm: hook + finale are moves; long clauses move; short punchy = CU."""
    if i == 0:
        return "pushIn"
    if i == n - 1:
        return "pullOut"
    if dur >= 3.6:
        kind = rng.pick(["pushIn", "drift", "descend", "overhead", "pullOut"])
    elif dur <= 2.3:
        kind = rng.pick(["holdCU", "lowCU", "holdMed"])
    else:
        kind = rng.pick(["holdWide", "holdMed", "holdCU", "twoShot"])
    if kind == prev:  # never the same move twice
        kind = rng.pick([k for k in CAM_KINDS if k != prev])
    return kind


def anchor_for(kind, set_id, rng, narrator_pt, extra_pts):
    """what the shot looks at: narrator head, an anchor prop, or the two-shot midpoint."""
    if kind == "twoShot" and extra_pts:
        ex = extra_pts[0]
        return [(narrator_pt[0] + ex[0]) / 2, 1.25, narrator_pt[2] + ex[2] / 2]
    if kind in ("lowCU", "holdCU") and rng.next() < 0.4:
        a = rng.pick(list(ANCHORS[set_id].values()))
        return [a[0], a[1], a[2]]
    return narrator_pt


def cast_for(set_id, section, i, rng, narrator_x):
    """who is on screen: always the narrator; extras join in people sections."""
    cast = [{"who": "narrator", "dx": 0.0}]
    if section in ("setup", "resolve") and i % 3 == 1:
        cast.append({"who": "gus", "dx": EXTRA["gus"]})
    elif section == "flashback":
        cast.append({"who": "mara", "dx": EXTRA["mara"]})
        if i % 2 == 1:
            cast.append({"who": "cow1", "dx": EXTRA["cow1"]})
    elif section == "empty" and i % 4 == 2:
        cast.append({"who": "cow2", "dx": EXTRA["cow2"]})
    for c in cast:
        if c["who"] == "narrator":
            c["x"] = round(narrator_x, 2)
        else:
            c["x"] = round(narrator_x + c.pop("dx"), 2)
        c["facing"] = -1 if (rng.next() < 0.5) else 1
        c["mode"] = "stand"
        c["gesture"] = "talk" if c["who"] == "narrator" else "idle"
    return cast


def main():
    with open(os.path.join(ROOT, "work", "clauses.json"), encoding="utf-8") as fh:
        clauses = json.load(fh)
    with open(os.path.join(ROOT, "work", "phrases.json"), encoding="utf-8") as fh:
        phrases = json.load(fh)
    with open(os.path.join(ROOT, "work", "story_source.json"), encoding="utf-8") as fh:
        source = json.load(fh)

    slug = source.get("slug") or slug_of(source["title"])
    digest = hashlib.sha1(slug.encode("utf-8")).hexdigest()
    rng = Rng(digest)
    total_f = int(phrases["total_f"])
    voice_total = float(phrases["total"])

    starts, sections, sec_of_clause = build_sections(clauses, total_f)

    # ---- shots: one per clause, section -> set, camera rhythm, cast
    shots = []
    prev_kind = None
    prev_set = None
    prev_b = None
    for i, c in enumerate(clauses):
        section = sec_of_clause[i]
        set_id = SECTION_SET[section]
        if set_id == prev_set and rng.next() < 0.22 and section not in ("flashback",):
            set_id = rng.pick([s for s in ("w", "s", "r") if s != set_id])
        dur = c["dur"]
        kind = pick_cam(i, len(clauses), dur, rng, prev_kind)
        prev_kind = kind

        anchor_name = NARRATOR_AT[set_id]
        na = ANCHORS[set_id][anchor_name]
        n_x = na[0] + (rng.next() - 0.5) * 0.7
        cast = cast_for(set_id, section, i, rng, n_x)
        extra_pts = [[m["x"], na[1], na[2] + 0.55] for m in cast if m["who"] != "narrator"]
        focus = anchor_for(kind, set_id, rng, [na[0], na[1] + 0.25, na[2]], extra_pts)

        a = max(0, math.floor(c["start"] * FPS) - 2)
        if prev_b is not None and a <= prev_b:
            a = prev_b + 1
        prev_b = a
        shots.append({
            "id": f"S{i + 1:02d}", "a": a, "b": None, "set": set_id, "kind": kind,
            "focus": [round(focus[0], 2), round(focus[1], 2), round(focus[2], 2)],
            "dof": DOF[kind], "cast": cast,
            "narrator": {"x": round(n_x, 2), "z": na[2]},
            "section": section,
        })
        prev_set = set_id

    # ---- the twist flash: freeze-gap + flash frame at the flashback section start
    flash_f = None
    for i, s in enumerate(shots):
        if s["section"] == "flashback":
            flash_f = s["a"]
            if i > 0:
                shots[i - 1]["b"] = flash_f - 14
            break
    # close all shot ends
    for k in range(len(shots) - 1):
        shots[k]["b"] = shots[k]["b"] or shots[k + 1]["a"]
    shots[-1]["b"] = total_f

    # ---- light plan: golden in the flashback + the final return
    light = [{"from": 0, "preset": "day"}]
    for name, t0, _ in sections:
        if name in GOLDEN_SECTIONS:
            light.append({"from": int(t0 * FPS), "preset": "golden"})
    # day returns after the flashback (next section start)
    golden_starts = [l for l in light if l["preset"] == "golden"]
    for g in golden_starts:
        for name, t0, _ in sections:
            fr0 = int(t0 * FPS)
            if fr0 > g["from"] and (name not in GOLDEN_SECTIONS):
                light.append({"from": fr0, "preset": "day"})
                break
    light.sort(key=lambda l: l["from"])

    # ---- palette (visual variety per story day)
    palettes = [
        {"wall": "#8a5a44", "floor": "#6d6d70", "accent": "#3f6fb5"},
        {"wall": "#5a6a7a", "floor": "#7a6d62", "accent": "#c98f2a"},
        {"wall": "#7a4a5a", "floor": "#66696d", "accent": "#2f7a8a"},
        {"wall": "#4a6a52", "floor": "#70706e", "accent": "#b5543f"},
    ]
    palette = palettes[int(digest, 16) % len(palettes)]

    story = {
        "slug": slug,
        "title": source["title"],
        "fps": FPS,
        "total_f": total_f,
        "voice_total": voice_total,
        "sections": sections,
        "flash": flash_f,
        "shots": [{"k": s["id"], "a": s["a"], "b": s["b"]} for s in shots],
        "light": light,
        "motif_at": [sections[0][1] + 0.25, sections[5][1] + 1.2, sections[8][1] + 0.8, sections[9][1] + 2.0],
        "glock_at": [
            [sections[3][1] + 0.4, [[0.0, 84, 0.5], [0.22, 88, 0.42], [0.5, 91, 0.3]]],
            [sections[8][1] + 0.4, [[0.0, 88, 0.42], [0.18, 91, 0.34], [0.42, 96, 0.26]]],
        ],
    }
    with open(os.path.join(ROOT, "work", "gen_story.json"), "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=1)

    # ---- js side: full shot detail for story_gen.js
    data = {
        "slug": slug,
        "total": total_f,
        "flash": flash_f,
        "light": light,
        "palette": palette,
        "extras": sorted({m["who"] for s in shots for m in s["cast"] if m["who"] != "narrator"}),
        "shots": [
            {
                "id": s["id"], "a": s["a"], "b": s["b"], "set": s["set"], "kind": s["kind"],
                "focus": s["focus"], "dof": s["dof"], "cast": s["cast"], "narrator": s["narrator"],
            }
            for s in shots
        ],
    }
    with open(os.path.join(ROOT, "web", "gen_data.js"), "w", encoding="utf-8") as fh:
        fh.write("// GENERATED by scripts/director.py - do not edit by hand.\n")
        fh.write(f"// story: {source['title']}\nexport const DATA = ")
        fh.write(json.dumps(data, ensure_ascii=False, indent=1))
        fh.write(";\n")

    print(f"director: {len(shots)} shots, {total_f} frames ({total_f / FPS:.1f}s), flash @ f{flash_f}")
    for name, t0, t1 in sections:
        print(f"  {name:9} {t0:7.2f} -> {t1:7.2f}")


if __name__ == "__main__":
    main()
