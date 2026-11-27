"""Generate an original, royalty-free soft synth bed for the Scoop demo (no samples, pure synthesis)."""
import sys, wave
import numpy as np

SR = 48000
dur = float(sys.argv[1]) if len(sys.argv) > 1 else 157.0
out = sys.argv[2] if len(sys.argv) > 2 else "video/work/music.wav"
bpm = 96.0
beat = 60.0 / bpm
n = int(SR * dur)
t = np.arange(n) / SR
mix = np.zeros((n, 2))

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

# I - vi - IV - V in C, two bars each (8 beats)
prog = [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62]]
bar = beat * 4
for start in np.arange(0, dur, bar * 2):
    chord = prog[int(start // (bar * 2)) % 4]
    a, b = int(start * SR), min(n, int((start + bar * 2 + 0.6) * SR))
    tt = np.arange(b - a) / SR
    env = np.minimum(1, tt / 0.9) * np.minimum(1, np.maximum(0, (bar * 2 + 0.6 - tt) / 0.9))
    for i, m in enumerate(chord[1:]):
        f = hz(m)
        v = (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * f * 2.003 * tt) + 0.18 * np.sin(2 * np.pi * f * 0.997 * tt + 1))
        pan = 0.3 + 0.4 * (i / 3)
        mix[a:b, 0] += 0.045 * env * v * (1 - pan)
        mix[a:b, 1] += 0.045 * env * v * pan
    # bass
    f = hz(chord[0] - 12)
    for k in range(8):
        s = int((start + k * beat) * SR)
        e = min(n, s + int(beat * SR))
        if s >= n:
            break
        tb = np.arange(e - s) / SR
        envb = np.exp(-tb * 3.2) * np.minimum(1, tb / 0.01)
        vb = np.sin(2 * np.pi * f * tb) + 0.2 * np.sin(4 * np.pi * f * tb)
        mix[s:e] += (0.11 * envb * vb)[:, None]
    # pluck arpeggio on eighth notes
    pattern = [0, 2, 4, 2, 3, 4, 2, 1]
    for k in range(16):
        s = int((start + k * beat / 2) * SR)
        if s >= n or start < bar * 2:  # arpeggio enters after intro
            continue
        e = min(n, s + int(0.6 * SR))
        tp = np.arange(e - s) / SR
        f = hz(chord[1:][pattern[k % 8] % 4] + 12)
        envp = np.exp(-tp * 7.0) * np.minimum(1, tp / 0.004)
        vp = np.sin(2 * np.pi * f * tp) + 0.25 * np.sin(2 * np.pi * 2 * f * tp) * np.exp(-tp * 12)
        pan = 0.25 if k % 2 else 0.75
        mix[s:e, 0] += 0.06 * envp * vp * (1 - pan)
        mix[s:e, 1] += 0.06 * envp * vp * pan
    # soft kick on beats 1 and 3, shaker on offbeats
    rng = np.random.default_rng(int(start))
    for k in range(8):
        s = int((start + k * beat) * SR)
        if s >= n or start < bar * 2:
            continue
        if k % 2 == 0:
            e = min(n, s + int(0.25 * SR)); tk = np.arange(e - s) / SR
            fk = 50 + 70 * np.exp(-tk * 30)
            mix[s:e] += (0.16 * np.exp(-tk * 14) * np.sin(2 * np.pi * np.cumsum(fk) / SR))[:, None]
        s2 = int((start + k * beat + beat / 2) * SR)
        e2 = min(n, s2 + int(0.06 * SR))
        if s2 < n:
            ns = rng.standard_normal(e2 - s2) * np.exp(-np.arange(e2 - s2) / SR * 60)
            ns = np.diff(np.concatenate([[0], ns]))
            mix[s2:e2] += (0.018 * ns)[:, None]

fade_in = np.minimum(1, t / 1.5)
fade_out = np.minimum(1, np.maximum(0, (dur - t) / 2.5))
mix *= (fade_in * fade_out)[:, None]
mix /= np.max(np.abs(mix)) + 1e-9
mix *= 0.7
pcm = (mix * 32767).astype(np.int16)
with wave.open(out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(out, dur)
