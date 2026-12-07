# Generates SKR.site's UI sounds from plain sine waves and seeded noise. Original, no samples.
# Run: python3 tools/make-sounds.py  (writes assets/sounds/*.wav, 22.05 kHz mono 16-bit)
import math, random, struct, wave, os
SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds')

def env(i, n, attack=0.004, decay=6.0):
    t = i / SR
    a = min(1.0, t / attack) if attack > 0 else 1.0
    return a * math.exp(-decay * t / (n / SR))

def tone(freqs, ms, amp=0.28, decay=5.0, attack=0.003, glide=None):
    n = int(SR * ms / 1000); out = []
    ph = [0.0] * len(freqs)
    for i in range(n):
        k = i / n; s = 0.0
        for j, f in enumerate(freqs):
            ff = f if not glide else f + (glide[j] - f) * k
            ph[j] += 2 * math.pi * ff / SR
            s += math.sin(ph[j]) + 0.18 * math.sin(2 * ph[j])
        out.append(amp * env(i, n, attack, decay) * s / len(freqs))
    return out

def noise(ms, amp=0.2, decay=7.0, lp=0.15, seed=7):
    r = random.Random(seed); n = int(SR * ms / 1000); y = 0.0; out = []
    for i in range(n):
        y += lp * (r.uniform(-1, 1) - y)
        out.append(amp * env(i, n, 0.002, decay) * y * 3)
    return out

def seq(*parts, gap_ms=0):
    out = []
    for p in parts:
        out += p + [0.0] * int(SR * gap_ms / 1000)
    return out

def mix(a, b):
    n = max(len(a), len(b)); return [(a[i] if i < len(a) else 0) + (b[i] if i < len(b) else 0) for i in range(n)]

def write(name, s):
    peak = max(1e-9, max(abs(x) for x in s)); g = min(1.0, 0.5 / peak)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x * g)) * 32767)) for x in s))

write('tap', tone([1750], 28, decay=7))
write('tab', seq(tone([880], 30, decay=5), tone([1320], 40, decay=6)))
write('toggle', tone([1240, 1860], 45, decay=6))
write('flip', mix(noise(150, decay=4, lp=0.08, seed=3), tone([420], 150, amp=0.08, glide=[880], decay=4)))
write('snap', tone([620], 34, decay=8))
write('trophy', seq(tone([1047], 70, decay=3), tone([1319], 70, decay=3), tone([1568], 70, decay=3), tone([2093], 180, decay=4)))
write('stamp', mix(tone([105], 140, amp=0.5, glide=[70], decay=5), noise(70, amp=0.3, decay=9, lp=0.3, seed=11)))
write('success', seq(tone([660], 80, decay=3.5), tone([990], 140, decay=4)))
write('error', seq(tone([440], 90, decay=3.5), tone([330], 150, decay=4)))
write('confirm', seq(tone([523, 784], 90, decay=3), tone([659, 988], 200, decay=3.5)))
