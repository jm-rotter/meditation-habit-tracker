#!/usr/bin/env python3
"""Pre-render guided-meditation narration with Kokoro-82M (Apache-2.0, offline) + gentle ffmpeg mastering.

Usage: render_voice_kokoro.py <texts.json> <out_dir> <kokoro.onnx> <voices.bin> <voice_id:label> [...]
Writes <out_dir>/<voice>/<hash>.m4a and <out_dir>/manifest.json (text -> per-voice file + real duration).
"""
import hashlib, json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

texts = json.load(open(sys.argv[1])); out = sys.argv[2]
kokoro = Kokoro(sys.argv[3], sys.argv[4])
voices = [a.split(':')[0] for a in sys.argv[5:]]
SPEED = 0.8   # slow, unhurried delivery
FILTER = ("highpass=f=70,lowpass=f=9500,equalizer=f=160:t=q:w=1:g=1.5,"
          "acompressor=threshold=-26dB:ratio=2:attack=25:release=300,"
          "aecho=0.85:0.5:55|110:0.13|0.07,apad=pad_dur=0.8,loudnorm=I=-21:TP=-2:LRA=7")
h = lambda t: hashlib.sha1(t.encode()).hexdigest()[:10]

manifest = {'voices': voices, 'clips': {}}
for v in voices:
    os.makedirs(os.path.join(out, v), exist_ok=True)
    for i, t in enumerate(texts):
        dest = os.path.join(out, v, h(t) + '.m4a')
        if os.path.exists(dest):  # reuse earlier render
            dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dest]))
            manifest['clips'].setdefault(t, {})[v] = {'f': os.path.basename(dest), 'd': round(dur, 2)}
            continue
        lang = 'en-gb' if v.startswith('b') else 'en-us'  # voice ids: af_heart (US female), bm_george (UK male)
        # "..." reads better as a pause than as an ellipsis glyph
        samples, sr = kokoro.create(t.replace('...', '.'), voice=v, speed=SPEED, lang=lang)
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, 'a.wav'); sf.write(wav, samples, sr)
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', FILTER, '-ac', '1', '-ar', '24000',
                            '-c:a', 'aac', '-b:a', '64k', dest], check=True)
        dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dest]))
        manifest['clips'].setdefault(t, {})[v] = {'f': os.path.basename(dest), 'd': round(dur, 2)}
        if i % 10 == 0: print(v, f'{i}/{len(texts)}', flush=True)
json.dump(manifest, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False)
print('done')
