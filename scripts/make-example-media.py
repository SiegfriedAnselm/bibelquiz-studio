"""Erzeugt die Medien des Beispielquiz selbst (keine fremden Dateien, frei verwendbar).

    python3 scripts/make-example-media.py

Schreibt nach templates/beispielquiz/media/: start.wav, stop.wav, beispiel-melodie.mp3
(die Melodie als MP3, damit die Vorlage klein bleibt – braucht ffmpeg)
"""
import math
import subprocess
import struct
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / 'templates' / 'beispielquiz' / 'media'


def tone(freq, seconds, volume=0.5, shape='sine'):
    n = int(RATE * seconds)
    fade = int(RATE * 0.01)
    samples = []
    for i in range(n):
        t = i / RATE
        if shape == 'square':
            v = 1.0 if math.sin(2 * math.pi * freq * t) >= 0 else -1.0
            v *= 0.5
        else:
            # leichte Obertöne für einen weicheren Klang
            v = (math.sin(2 * math.pi * freq * t) + 0.3 * math.sin(4 * math.pi * freq * t)) / 1.3
        env = min(1.0, i / fade, (n - i) / fade) if fade else 1.0
        samples.append(v * volume * env)
    return samples


def silence(seconds):
    return [0.0] * int(RATE * seconds)


def write(name, samples):
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * 32000)) for s in samples))


NOTE = {'C4': 261.63, 'D4': 293.66, 'E4': 329.63, 'F4': 349.23, 'G4': 392.0, 'A4': 440.0,
        'B4': 493.88, 'C5': 523.25, 'D5': 587.33, 'E5': 659.25, 'G5': 783.99}

# Start: drei kurze Töne und ein hoher
write('start.wav', tone(660, 0.15) + silence(0.1) + tone(660, 0.15) + silence(0.1)
      + tone(660, 0.15) + silence(0.1) + tone(990, 0.5))

# Stopp: tiefer Summer
write('stop.wav', tone(150, 0.9, volume=0.45, shape='square'))

# Eine selbst ausgedachte Melodie (ca. 20 s) für die Ohrwurm-Beispielfrage
melody = [
    ('C4', 1), ('E4', 1), ('G4', 1), ('C5', 2), ('B4', 1), ('A4', 1), ('G4', 2),
    ('F4', 1), ('A4', 1), ('C5', 1), ('D5', 2), ('C5', 1), ('B4', 1), ('C5', 3),
    ('E5', 1), ('D5', 1), ('C5', 1), ('A4', 2), ('G4', 1), ('E4', 1), ('G4', 2),
    ('F4', 1), ('E4', 1), ('D4', 1), ('G4', 2), ('E4', 1), ('D4', 1), ('C4', 4),
]
beat = 0.4
song = []
for note, beats in melody:
    song += tone(NOTE[note], beats * beat * 0.92, volume=0.45) + silence(beats * beat * 0.08)
write('beispiel-melodie.wav', song)
# Als MP3 (48 kbit/s, mono) etwa ein Siebtel so groß wie die WAV-Datei
try:
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(OUT / 'beispiel-melodie.wav'),
                    '-codec:a', 'libmp3lame', '-b:a', '48k', '-ac', '1', str(OUT / 'beispiel-melodie.mp3')], check=True)
finally:
    (OUT / 'beispiel-melodie.wav').unlink(missing_ok=True)
print('Medien geschrieben nach', OUT)
