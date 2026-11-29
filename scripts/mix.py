# Final mix for "The $75 Vending Machine": voice (gain only) + score (ducked under speech, per-section
# level automation relative to the voice) + SFX stem. Master to -14 LUFS integrated (YouTube target),
# true peak <= -1.2 dBTP. Writes work/mix.wav and prints a loudness report per section.
import os
import time

import numpy as np
from scipy import ndimage, signal

from dsp import (SR, dbg, integrated, lra, momentary_max, norm_to, read_wav, st, true_peak,
                 write_wav)
import timeline as T

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WORK = os.path.join(ROOT, "work")

N = T.N
TARGET_LUFS = -14.0
CEIL_DBTP = -1.2
DUCK_DB = -10.5

# music level per section (LU relative to the voice in that section, after ducking)
MUSIC_TARGET = {
    "intro": -12.0, "setup": -10.5, "project": -10.5, "notes": -12.0, "hours": -11.0,
    "flashback": -10.0, "empty": -12.5, "pensive": -11.5, "resolve": -11.0, "final": -10.5,
}
SFX_REL_DB = -9.0  # sfx stem momentary peak relative to the voice's momentary peak


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


def load_voice():
    x, sr = read_wav(os.path.join(WORK, "voice.wav"))
    v = x[0] if x.shape[0] == 1 else x.mean(0)
    if sr != SR:
        g = np.gcd(sr, SR)
        v = signal.resample_poly(v, SR // g, sr // g)
    out = np.zeros(N)
    out[: min(N, len(v))] = v[:N]
    return st(out)


def load_stem(name):
    x, sr = read_wav(os.path.join(WORK, name))
    assert sr == SR, f"{name}: {sr} != {SR}"
    out = np.zeros((2, N))
    out[:, : min(N, x.shape[1])] = x[:, :N]
    return out


def duck_db(spans, depth=DUCK_DB, pre=0.12, post=0.4, att=0.12, rel=0.5):
    ctrl = 1000
    nc = int(N / SR * ctrl) + 2
    va = np.zeros(nc)
    for s, e in spans:
        va[max(0, int((s - pre) * ctrl)): int((e + post) * ctrl)] = 1.0
    ka, kr = 1 - np.exp(-1 / (att * ctrl)), 1 - np.exp(-1 / (rel * ctrl))
    env = np.zeros(nc)
    e = 0.0
    for i in range(nc):
        tgt = va[i]
        e += (tgt - e) * (ka if tgt > e else kr)
        env[i] = e
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, depth * env)


def section_gains(m_ducked, v):
    gains = {}
    for name, a, b in T.SECTIONS:
        seg = slice(int(a * SR), int(b * SR))
        Lv = integrated(v[:, seg])
        Lm = integrated(m_ducked[:, seg])
        gains[name] = (Lv + MUSIC_TARGET[name] - Lm) if np.isfinite(Lm) else 0.0
    curve = np.zeros(N)
    t = np.arange(N) / SR
    for name, a, b in T.SECTIONS:
        curve[t >= a] = gains[name]
    sm = ndimage.uniform_filter1d(curve, int(0.5 * SR), mode="nearest")
    # keep the flashback / empty switches tight (picture cuts there)
    hard = np.zeros(N, bool)
    for f in T.FLASH:
        hard[int((f / 30 - 0.2) * SR): int((f / 30 + 0.2) * SR)] = True
    curve = np.where(hard, curve, sm)
    return curve, gains


def limit(x, ceil_dbtp=CEIL_DBTP, look=0.004, smooth=0.0006):
    """feed-forward look-ahead limiter (mono-linked): caps true peak while keeping loudness."""
    from scipy import ndimage
    ceil = dbg(ceil_dbtp)
    peak = np.abs(x).max(axis=0)
    tgt = np.minimum(1.0, ceil / np.maximum(peak, 1e-9))
    tgt = ndimage.minimum_filter1d(tgt, int(look * SR))          # dip BEFORE the peak
    tgt = ndimage.uniform_filter1d(tgt, max(1, int(smooth * SR)))
    return x * tgt[None, :]


def main():
    log("loading stems")
    v = load_voice()
    music = load_stem("music.wav")
    sfx = load_stem("sfx.wav")

    log("ducking music under speech")
    spans = T.speech_spans(merge=0.35)
    d = duck_db(spans)
    music_d = music * dbg(-d)[None, :]

    log("per-section music levels")
    gcurve, gains = section_gains(music_d, v)
    music_final = music_d * dbg(gcurve)[None, :]

    log("sfx level")
    vs_mm = momentary_max(v)
    sfx_mm = momentary_max(sfx)
    sfx_gain = vs_mm + SFX_REL_DB - sfx_mm
    sfx_final = sfx * dbg(sfx_gain)

    mix = v + music_final + sfx_final

    # normalize to target loudness, then cap true peak with the look-ahead limiter
    # (ceiling set 0.35 dB under spec: inter-sample overshoot measured at ~0.15-0.3 dB)
    mix = norm_to(mix, TARGET_LUFS, mode="integrated")
    tp = true_peak(mix)
    if tp > CEIL_DBTP:
        mix = limit(mix, ceil_dbtp=CEIL_DBTP - 0.35)
        tp = true_peak(mix)

    out = os.path.join(WORK, "mix.wav")
    write_wav(out, mix, 24)
    log(f"wrote {out}")

    print("\nloudness report (LUFS integrated per section):")
    print(f"{'section':<10} {'voice':>7} {'music':>7} {'sfx':>7}   music gain")
    for name, a, b in T.SECTIONS:
        seg = slice(int(a * SR), int(b * SR))
        lv = integrated(v[:, seg])
        lm = integrated(music_final[:, seg])
        ls = integrated(sfx_final[:, seg])
        f_ = lambda x: f"{x:7.1f}" if np.isfinite(x) else "      -"
        print(f"{name:<10} {f_(lv)} {f_(lm)} {f_(ls)}   {gains[name]:+6.1f} dB")
    print(f"\nfinal: integrated {integrated(mix):.1f} LUFS | LRA {lra(mix):.1f} | true peak {true_peak(mix):.2f} dBTP")
    print(f"length: {mix.shape[1] / SR:.3f} s @ {SR} Hz stereo 24-bit")


if __name__ == "__main__":
    main()
