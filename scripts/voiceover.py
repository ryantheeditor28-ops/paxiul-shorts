# Voiceover builder: script.md -> per-paragraph TTS -> phrases.json + voice.wav/mp3.
# Paragraph boundaries give frame-accurate phrase timing without forced alignment.
# Usage: python scripts/voiceover.py [--rate -4%] [--gap 0.55]
import re, subprocess, sys, wave, json, os, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "work"
VO = WORK / "vo"
VOICE = "en-US-BrianMultilingualNeural"
LEAD_IN, TAIL = 0.30, 0.40
SR = 24000  # edge-tts native rate

def args_val(name, default):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default

RATE = args_val("--rate", "-4%")
GAP = float(args_val("--gap", "0.55"))

def load_paragraphs():
    md = (ROOT / "work" / "script.md").read_text(encoding="utf8")
    body = md.split("## Script", 1)[1].split("## Cast", 1)[0]
    paras = [re.sub(r"\s+", " ", p).strip() for p in body.split("\n\n")]
    return [p for p in paras if p and not p.startswith("#")]

def synth(text, out):
    for attempt in range(4):
        r = subprocess.run([
            "edge-tts", "--voice", VOICE, f"--rate={RATE}",
            "--text", text, "--write-media", str(out),
        ], capture_output=True)
        if r.returncode == 0 and out.exists() and out.stat().st_size > 10000:
            return
        time.sleep(1.0 + attempt)
        if out.exists(): out.unlink()
    raise RuntimeError(f"TTS failed for: {text[:60]}...")

def wav_of(mp3):
    """decode mp3 -> 24k mono s16 wav next to it, return sample count"""
    wav = mp3.with_suffix(".wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp3),
                    "-ar", str(SR), "-ac", "1", "-sample_fmt", "s16", str(wav)],
                   check=True, capture_output=True)
    with wave.open(str(wav), "rb") as w:
        return w.getnframes()

def main():
    paras = load_paragraphs()
    print(f"script: {len(paras)} paragraphs, {sum(len(p.split()) for p in paras)} words, rate {RATE}")
    VO.mkdir(parents=True, exist_ok=True)
    phrases, t, frames = [], LEAD_IN, int(round(LEAD_IN * 30))
    for i, text in enumerate(paras, 1):
        mp3 = VO / f"p{i:02d}.mp3"
        synth(text, mp3)
        n = wav_of(mp3)
        dur = n / SR
        start_f = int(round(t * 30))
        end = t + dur
        end_f = int(round(end * 30))
        phrases.append({"i": i, "text": text, "start": round(t, 3), "end": round(end, 3),
                        "start_f": start_f, "end_f": end_f, "dur": round(dur, 3),
                        "words": len(text.split())})
        print(f"  p{i:02d}  {dur:6.2f}s  ({len(text.split()):3d}w)  f{start_f}-{end_f}  {text[:52]}...")
        t = end + GAP
        frames = end_f
    total = t - GAP + TAIL
    total_f = int(round(total * 30))

    # stitch: lead-in silence + p1 [gap p2]... + tail  (24k mono s16)
    out = (WORK / "voice.wav").with_name("voice.wav")
    with wave.open(str(out), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"\x00\x00" * int(LEAD_IN * SR))
        for i, ph in enumerate(phrases, 1):
            with wave.open(str(VO / f"p{i:02d}.wav"), "rb") as r:
                w.writeframes(r.readframes(r.getnframes()))
            if i < len(phrases):
                w.writeframes(b"\x00\x00" * int(GAP * SR))
        w.writeframes(b"\x00\x00" * int(TAIL * SR))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(out),
                    "-b:a", "192k", str(WORK / "voice.mp3")], check=True)

    meta = {"voice": VOICE, "rate": RATE, "gap": GAP, "lead_in": LEAD_IN, "tail": TAIL,
            "fps": 30, "total": round(total, 3), "total_f": total_f,
            "duration": f"{int(total//60)}:{total%60:04.1f}", "phrases": phrases}
    (WORK / "phrases.json").write_text(json.dumps(meta, indent=2), encoding="utf8")
    print(f"voice.wav/mp3: {int(total//60)}:{total%60:04.1f}  ({total_f} frames @30fps)")
    print(f"phrases.json: {len(phrases)} phrases -> {WORK / 'phrases.json'}")

if __name__ == "__main__":
    main()
