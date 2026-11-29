# Clause map for "The $75 Vending Machine": every narrator clause -> start/end frames.
# Aligns clause token lists to whisper word timestamps (work/words.json) per phrase
# (difflib handles the "$75" / "seventy-five dollars" and contraction mismatches).
# Writes work/clauses.json — the new shot table is generated from this.
import difflib
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WORK = os.path.join(ROOT, "work")
FPS = 30

CLAUSES = {
    1: ["For seventy-five dollars,", "I bought a broken vending machine",
        "that had been keeping a secret for twelve years."],
    2: ["Last summer,", "a restaurant near me was closing down,",
        "and the owner just wanted the old machine gone.", "It was rusty.",
        "It barely worked.", "It hummed like an angry refrigerator.",
        "I figured I'd clean it up,", "fix the coin slot,",
        "and park it in my garage as a little weekend project.",
        "The owner practically helped me load it into the truck."],
    3: ["While I was scrubbing the inside,", "one of the coin compartments refused to come off.",
        "I wiggled it.", "I tapped it.", "I got impatient and grabbed a screwdriver.",
        "And behind the metal casing, something slid out —", "folded pieces of paper.",
        "First one.", "Then dozens.",
        "Then hundreds of them, packed in like they'd been growing there for years.",
        "Each one folded tight,", "like a tiny letter nobody was supposed to find."],
    4: ["They weren't receipts.", "Every single note was handwritten,",
        "and every single one was dated —", "the oldest was more than twelve years old.",
        "Some were jokes.", "Some were complaints about terrible Tuesdays.",
        'One said, "If you\'re reading this, I hope things got better."',
        'Another said, "Got the job today. First paycheck next Friday."',
        'And one just said, "Good luck today, Dave."'],
    5: ["I read those notes for six straight hours.",
        "By the end of it, I was emotionally invested in the careers of complete strangers."],
    6: ["You see, the machine used to live in the restaurant's break room,",
        "and years ago, a night-shift worker started leaving little notes inside it for whoever came in after them.",
        "Then their coworkers joined in.",
        "It became an unofficial tradition — twelve years of people quietly hiding pieces of their lives inside a soda machine."],
    7: ["Here's the strange part.", "The restaurant changed owners twice.",
        "The original writer moved away years ago.", "Nobody knew how many people had taken part,",
        "and nobody had ever emptied the compartment.",
        "All those notes were just sitting there, waiting for somebody to buy the machine."],
    8: ["And that's what kept me up that night — all those little unanswered questions.",
        "Did the person with the bad Tuesday feel better?", "Did the one who got the job keep it?",
        "Somewhere out there, someone who wrote one of these has no idea it's still there."],
    9: ["I didn't throw a single note away.", "I cleaned up an old wooden box,",
        "organized every note by year,",
        "and drove them back to the man who had watched over that machine for a decade.",
        "He recognized the handwriting immediately.",
        "And now he's trying to find the people who wrote them."],
    10: ["The machine still sits in my garage.", "It doesn't work well.", "It never did.",
         "But something people used just to buy a soda ended up remembering more than any of us did."],
}

FLASHES = [2344, 2841]  # clause starts near these snap onto them

# ---------------------------------------------------------------- GEN mode
# Daily pipeline (GEN_CLAUSES=1): no hand-written clause map. Each phrase is split
# into clauses automatically (comma / conjunction / dash boundaries, 3-13 words),
# then aligned to the whisper word timestamps exactly as below.
GEN = os.environ.get("GEN_CLAUSES") == "1"
_CJ = r"(?:and|but|so|because|then|or|until|when|while|which|who|that|as|if|after|before)"


def auto_clauses(text, maxw=13, minw=3):
    """Split one narration paragraph into narrator clauses (punctuation-driven)."""
    text = re.sub(r"\s+", " ", text.strip())
    text = text.replace("\u2014", ", ").replace("\u2013", ", ").replace("; ", ", ")
    out = []
    for sent in re.split(r"(?<=[.!?])\s+", text):
        sent = sent.strip()
        if not sent:
            continue
        pieces = [p.strip(" ,") for p in re.split(r",\s+", sent) if p.strip(" ,")]
        cur = ""
        for piece in pieces:
            candidate = f"{cur}, {piece}" if cur else piece
            cw = len(candidate.split())
            starts_cj = bool(re.match(rf"^{_CJ}\b", piece, re.I))
            if cur and (cw > maxw or (starts_cj and len(cur.split()) >= 3)):
                out.append(cur)
                cur = piece
            else:
                cur = candidate
        if cur:
            out.append(cur)
    merged = []
    for c in out:
        if merged and len(c.split()) < minw:
            merged[-1] += ", " + c
        elif merged and len(merged[-1].split()) < 2:
            merged[-1] += ", " + c
        else:
            merged.append(c)
    return merged


if GEN:
    FLASHES = []


def norm(tok):
    return re.sub(r"[^a-z0-9$]", "", tok.lower())


words = json.load(open(os.path.join(WORK, "words.json"), encoding="utf-8"))
phrases = json.load(open(os.path.join(WORK, "phrases.json"), encoding="utf-8"))["phrases"]

out = []
wptr = 0
for ph in phrases:
    pw = words[wptr:wptr + ph["words"] + 6]  # small slack for the 1-word whisper diff
    # keep only words inside the phrase window (with a little edge slack)
    lo, hi = ph["start"] - 0.35, ph["end"] + 0.35
    pw = [w for w in pw if lo - 0.2 <= w["start"] <= hi + 0.2]
    wtoks = [norm(w["text"]) for w in pw]
    cl_texts = auto_clauses(ph["text"]) if GEN else CLAUSES[ph["i"]]
    ctoks = [[norm(t) for t in c.split() if norm(t)] for c in cl_texts]
    flat = [t for c in ctoks for t in c]

    sm = difflib.SequenceMatcher(a=flat, b=wtoks, autojunk=False)
    # map each flat clause-token index -> matched whisper word index (or None)
    w2c = {}
    for a, b, size in sm.get_matching_blocks():
        for k in range(size):
            w2c[a + k] = b + k

    idx = 0
    for ci, c in enumerate(cl_texts):
        toks = ctoks[ci]
        first_wi = next((w2c[idx + k] for k in range(len(toks)) if (idx + k) in w2c), None)
        last_wi = next((w2c[idx + len(toks) - 1 - k] for k in range(len(toks)) if (idx + len(toks) - 1 - k) in w2c), None)
        if first_wi is None or last_wi is None:  # totally unmatched clause: interpolate
            unmatched_times = [w["start"] for w in pw if w not in [pw[j] for j in w2c.values()]]
            t0 = unmatched_times[0] if unmatched_times else ph["start"]
            t1 = unmatched_times[-1] if unmatched_times else ph["end"]
        else:
            t0 = pw[first_wi]["start"]
            t1 = pw[last_wi]["end"]
        out.append({"id": f"C{len(out) + 1:02d}", "phrase": ph["i"], "text": c,
                    "start": round(t0, 3), "end": round(t1, 3)})
        idx += len(toks)
    wptr += ph["words"]

# clean pass: enforce monotonic, non-overlapping spans
for i, c in enumerate(out):
    if i + 1 < len(out):
        c["end"] = min(c["end"], out[i + 1]["start"])
    c["dur"] = round(c["end"] - c["start"], 3)

# snap to the fixed flash frames
for c in (out if not GEN else []):
    for fl in FLASHES:
        if abs(c["start"] * FPS - fl) < 22:
            c["start"] = fl / FPS
            if c["dur"] < 0.4:
                c["dur"] = 0.4
            c["end"] = c["start"] + c["dur"]

with open(os.path.join(WORK, "clauses.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)

print(f"{'id':4} {'f0':>5} {'f1':>5} {'dur':>5}  text")
for c in out:
    f0 = math.floor(c["start"] * FPS)
    f1 = math.ceil(c["end"] * FPS)
    print(f"{c['id']:4} {f0:5d} {f1:5d} {c['dur']:5.2f}  {c['text'][:70]}")
