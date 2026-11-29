# Generates the v2 shot table (one shot per clause) from work/clauses.json.
# Prints the JS SHOTS skeleton + the new music sections + a markdown table.
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FPS = 30

SET = {  # clause id -> set: g(arage) / e(xterior) / b(reak room)
    **{f"C{i:02d}": "g" for i in list(range(1, 4)) + list(range(14, 37)) + [41] + list(range(47, 54)) + list(range(57, 61))},
    **{f"C{i:02d}": "e" for i in list(range(4, 14)) + [42, 43] + list(range(54, 57))},
    **{f"C{i:02d}": "b" for i in list(range(37, 41)) + list(range(44, 47))},
}

FLASH = {37: 2344, 41: 2841}  # these shots start exactly on their flash

clauses = json.load(open(os.path.join(ROOT, "work", "clauses.json"), encoding="utf-8"))
assert len(clauses) == 60

shots = []
prev_b = -999
for c in clauses:
    i = int(c["id"][1:])
    if i in FLASH:
        a = FLASH[i]
        if shots:
            shots[-1]["b"] = a - 14  # freeze-gap before the flash
    else:
        a = max(prev_b + 12, math.floor(c["start"] * FPS) - 4)
    shots.append({"id": f"N{i:02d}", "a": a, "b": None, "set": SET[c["id"]], "clause": c["id"], "text": c["text"]})
    prev_b = a
shots[-1]["b"] = 4420
for k in range(len(shots) - 1):
    shots[k]["b"] = shots[k]["b"] or shots[k + 1]["a"]

print("// ---- JS SHOTS skeleton (cameras/pose hand-written in story.js) ----")
for s in shots:
    print(f'  {{ id: "{s["id"]}", a: {s["a"]:4d}, b: {s["b"]:4d}, set: "{s["set"]}", focus: [0, 1.2, -3.0], dof: [0.6, 10] }},')

print()
print("// ---- music sections ----")
sec_names = ["intro", "setup", "project", "notes", "hours", "flashback", "empty", "pensive", "resolve", "final"]
sec_starts = [shots[0]["a"], shots[3]["a"], shots[13]["a"], shots[25]["a"], shots[34]["a"],
              2344, 2841, shots[46]["a"], shots[50]["a"], shots[56]["a"]]
for i, name in enumerate(sec_names):
    t0 = sec_starts[i] / FPS
    t1 = (sec_starts[i + 1] / FPS) if i + 1 < len(sec_names) else 147.346
    print(f'    ("{name}", {t0:.3f}, {t1:.3f}),')

print()
print("| # | Frames | Dur | Clause | Set | Shot |")
print("|---|--------|-----|--------|-----|------|")
for s in shots:
    dur = (s["b"] - s["a"]) / FPS
    print(f"| {s['id']} | {s['a']}–{s['b']} | {dur:.1f}s | {s['clause']} {s['text'][:48]} | {s['set']} | |")
