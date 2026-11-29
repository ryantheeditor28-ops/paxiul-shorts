# Captions for "The $75 Vending Machine".
# Transcribes work/voice.wav with word-level timestamps (faster-whisper), then writes:
#   work/words.json                      word list (start/end/text) on the master timeline
#   out/the_75_vending_machine.srt       sentence-level sidecar for YouTube upload
#   work/captions.ass                    word-pop burn-in style: 2-4 words per cue, karaoke
#                                        highlight (spoken = white, upcoming = warm gray),
#                                        white text + ink outline, lower-center, pop-in.
# Voice.wav starts at master t=0 (mix.py places it at sample 0), so whisper times map
# 1:1 onto the video timeline. Sanity-checks against work/phrases.json.
import json
import os
import re
import wave

import numpy as np
from faster_whisper import WhisperModel
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WORK = os.path.join(ROOT, "work")
OUT = os.path.join(ROOT, "out")


def story_slug():
    """srt filename slug: from story_source.json (GEN daily) or the v2 story name"""
    src = os.path.join(WORK, "story_source.json")
    if os.path.exists(src):
        with open(src, encoding="utf-8") as fh:
            return json.load(fh).get("slug", "story")
    return "the_75_vending_machine"


def load_voice_16k(path):
    """Decode the PCM wav ourselves (av 19 dropped the kwarg faster-whisper passes)."""
    with wave.open(path, "rb") as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    if sr != 16000:
        g = np.gcd(sr, 16000)
        x = signal.resample_poly(x, 16000 // g, sr // g)
    return np.ascontiguousarray(x, dtype=np.float32)


# ---------------------------------------------------------------- 1. transcribe
print("loading whisper base.en ...", flush=True)
model = WhisperModel("base.en", device="cpu", compute_type="int8")
audio = load_voice_16k(os.path.join(WORK, "voice.wav"))
segments, info = model.transcribe(
    audio,
    language="en",
    beam_size=5,
    word_timestamps=True,
    vad_filter=True,
    condition_on_previous_text=False,
)

words = []
for seg in segments:
    for w in seg.words:
        t = w.word.strip()
        if t:
            words.append({"start": round(w.start, 3), "end": round(w.end, 3), "text": t})

print(f"transcribed {len(words)} words, {words[-1]['end']:.2f}s span", flush=True)
with open(os.path.join(WORK, "words.json"), "w", encoding="utf-8") as f:
    json.dump(words, f, ensure_ascii=False, indent=1)

# sanity check against the known script (count + rough coverage)
try:
    with open(os.path.join(WORK, "phrases.json"), encoding="utf-8") as f:
        phrases = json.load(f)["phrases"]
    expected = sum(p["words"] for p in phrases)
    print(f"script says {expected} words across {len(phrases)} phrases; "
          f"whisper got {len(words)} ({abs(len(words) - expected)} diff)", flush=True)
except Exception as e:
    print("phrase check skipped:", e)

# ---------------------------------------------------------------- 2. chunks
def chunk_words(ws, max_words=4, max_chars=16, max_gap=0.55, sentence_break=True):
    """Group words into pop-caption cues. Break on punctuation, gaps, size."""
    chunks, cur = [], []

    def flush():
        nonlocal cur
        if cur:
            chunks.append(cur)
            cur = []

    for i, w in enumerate(ws):
        if cur:
            prev = cur[-1]
            gap = w["start"] - prev["end"]
            joined = " ".join(x["text"] for x in cur)
            long_enough = len(joined) + 1 + len(w["text"]) > max_chars
            ends_sentence = sentence_break and prev["text"][-1:] in ".!?"
            ends_clause = sentence_break and prev["text"][-1:] in "," and len(cur) >= 2
            if gap > max_gap or long_enough or ends_sentence or ends_clause or len(cur) >= max_words:
                flush()
        cur.append(w)
    flush()

    # merge lonely single-word cues into a neighbor when the join stays small
    merged = []
    for c in chunks:
        if len(c) == 1 and merged:
            prev = merged[-1]
            if len(prev) < max_words and len(" ".join(x["text"] for x in prev)) + 1 + len(c[0]["text"]) <= max_chars + 5:
                prev.extend(c)
                continue
        merged.append(list(c))
    return merged


def cue_bounds(chunk, nxt):
    start = chunk[0]["start"]
    end = chunk[-1]["end"] + 0.12
    if nxt is not None:
        # never overlap the next cue (libass would collision-shift the text)
        end = min(end, nxt[0]["start"] - 0.005)
    return start, end


# ---------------------------------------------------------------- 3. ASS (burn-in)
def ts_ass(t):
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


INK = "&H00261724"        # outline: the video's ink #241726
WHITE = "&H00FFFFFF"      # spoken word
DIM = "&H00ACB4B9"        # upcoming words: warm gray #B9B4AC

ASS_HEADER = f"""[Script Info]
; word-pop captions - The $75 Vending Machine
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Pop,Arial Black,74,{WHITE},{DIM},{INK},&H96000000,0,0,0,0,100,100,0.6,0,1,5,1.5,2,80,80,330,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def ass_line(chunk, nxt):
    start, end = cue_bounds(chunk, nxt)
    # entry pop: start small, overshoot, settle
    tags = r"{\fad(50,70)\fscx86\fscy86\t(0,80,\fscx105\fscy105)\t(80,150,\fscx100\fscy100)}"
    parts = []
    for i, w in enumerate(chunk):
        if i + 1 < len(chunk):
            k = max(1, int(round((chunk[i + 1]["start"] - w["start"]) * 100)))
        else:
            k = max(1, int(round((end - w["start"]) * 100)))
        parts.append(rf"{{\k{k}}}{w['text']}")
    text = " ".join(parts)
    return f"Dialogue: 0,{ts_ass(start)},{ts_ass(end)},Pop,,0,0,0,,{tags}{text}"


# ---------------------------------------------------------------- 4. SRT (sidecar)
def ts_srt(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def chunk_sentences(ws, max_chars=44, max_words=13, max_dur=4.2):
    chunks, cur = [], []

    def flush():
        nonlocal cur
        if cur:
            chunks.append(cur)
            cur = []

    for w in ws:
        if cur:
            joined = " ".join(x["text"] for x in cur)
            dur = w["end"] - cur[0]["start"]
            end_sent = cur[-1]["text"][-1:] in ".!?"
            comma = cur[-1]["text"][-1:] == "," and len(joined) >= 30
            if end_sent or comma or len(joined) + 1 + len(w["text"]) > max_chars or len(cur) >= max_words or dur > max_dur:
                flush()
        cur.append(w)
    flush()
    return chunks


def srt_block(i, chunk, nxt_start=None):
    text = " ".join(w["text"] for w in chunk)
    if len(text) > 34:  # balance a 2-line wrap
        best, bestd = None, 1e9
        for j in range(3, len(chunk) - 1):
            a = " ".join(w["text"] for w in chunk[:j])
            d = abs(len(a) - len(text) / 2)
            if d < bestd:
                best, bestd = j, d
        text = " ".join(w["text"] for w in chunk[:best]) + "\n" + " ".join(w["text"] for w in chunk[best:])
    end = chunk[-1]["end"] + 0.05
    if nxt_start is not None:
        end = min(end, nxt_start - 0.001)
    return f"{i}\n{ts_srt(chunk[0]['start'])} --> {ts_srt(end)}\n{text}\n"


# ---------------------------------------------------------------- 5. write
os.makedirs(OUT, exist_ok=True)
pops = chunk_words(words)
with open(os.path.join(WORK, "captions.ass"), "w", encoding="utf-8", newline="\n") as f:
    f.write(ASS_HEADER)
    for i, c in enumerate(pops):
        f.write(ass_line(c, pops[i + 1] if i + 1 < len(pops) else None) + "\n")
print(f"ass: {len(pops)} pop cues -> work/captions.ass", flush=True)

sents = chunk_sentences(words)
_srt_name = re.sub(r"[^a-z0-9-]+", "_", story_slug().lower()) + ".srt"
with open(os.path.join(OUT, _srt_name), "w", encoding="utf-8", newline="\n") as f:
    for i, c in enumerate(sents, 1):
        nxt = sents[i][0]["start"] if i < len(sents) else None
        f.write(srt_block(i, c, nxt) + "\n")
print(f"srt: {len(sents)} cues -> out/the_75_vending_machine.srt", flush=True)
