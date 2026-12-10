"""Render the two original eight-bar dungeon loops with the Python standard library."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import sys
import wave

RATE = 22050
OUT = Path(__file__).resolve().parents[1] / "assets"
# An answering, four-note bell figure above descending Dorian bass.
ROOTS = (50, 48, 46, 48, 50, 53, 55, 48)
MELODY = ((69, 72, 74, 76), (67, 71, 69, 67), (65, 69, 72, 69), (67, 62, 64, 67),
          (74, 76, 77, 81), (72, 69, 65, 69), (74, 71, 67, 64), (67, 64, 62, 69))


def render(battle):
    beat = 60 / (128 if battle else 86)
    samples = array('f', [0]) * round(32 * beat * RATE)

    def note(start, length, pitch, gain, voice):
        first = round(start * beat * RATE)
        count = round(length * beat * RATE)
        frequency = 440 * 2 ** ((pitch - 69) / 12)
        for i in range(count):
            t = i / RATE
            phase = 2 * pi * frequency * t
            if voice == 'drum':
                sound = sin(2 * pi * 52 * t + 9 * (1 - exp(-32 * t))) * exp(-16 * t)
            elif voice == 'bass':
                sound = (sin(phase) + .24 * sin(2 * phase)) * exp(-3 * t)
            else:
                sound = (sin(phase) + .25 * sin(3 * phase) + .13 * sin(4.01 * phase)) * exp(-5 * t)
            envelope = min(1, i / 140, (count - i - 1) / 450)
            samples[(first + i) % len(samples)] += gain * envelope * sound

    for bar, (root, phrase) in enumerate(zip(ROOTS, MELODY)):
        start = bar * 4
        if battle:
            for offset in (0, .75, 1.5, 2, 2.75, 3.5):
                note(start + offset, .44, root - (12 if offset in (0, 2) else 5), .22, 'bass')
            for offset in (0, 1.5, 2, 3.25):
                note(start + offset, .38, 0, .18, 'drum')
            for offset, pitch in zip((.5, 1.25, 2.5, 3), phrase):
                note(start + offset, .72, pitch, .19, 'bell')
        else:
            note(start, 3.7, root - 12, .21, 'bass')
            note(start + 2, 1.9, root + 7, .12, 'bass')
            for offset, pitch in zip((0, 1.5, 2.25, 3.5), phrase):
                note(start + offset, 1.5, pitch, .19, 'bell')
                note(start + offset + .375, 1.3, pitch, .043, 'bell')
    pcm = array('h', (round(min(1, max(-1, s)) * 32767) for s in samples))
    if sys.byteorder != 'little':
        pcm.byteswap()
    with wave.open(str(OUT / ('battle.wav' if battle else 'explore.wav')), 'wb') as f:
        f.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        f.writeframes(pcm.tobytes())


if __name__ == '__main__':
    render(False)
    render(True)
