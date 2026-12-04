#!/usr/bin/env python3
"""Pre-render guided-meditation narration with Piper (offline neural TTS) + gentle ffmpeg mastering.

Usage: render_voice.py <texts.json> <out_dir> <voice:model.onnx> [<voice:model.onnx> ...]
Writes <out_dir>/<voice>/<hash>.m4a and <out_dir>/manifest.json (text -> per-voice file + real duration).
Voices used are public-domain (LibriVox-trained) Piper voices; see public/voice/CREDITS.txt.
"""
import hashlib, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

texts = json.load(open(sys.argv[1]))
out = sys.argv[2]
voices = dict(a.split(':', 1) for a in sys.argv[3:])
PY = sys.executable

# calm delivery: slow, low variability; soft warm EQ, a touch of room, even loudness
FILTER = ("highpass=f=75,lowpass=f=8500,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3500:t=q:w=1.2:g=-2,"
          "acompressor=threshold=-24dB:ratio=2.2:attack=20:release=250,"
          "aecho=0.85:0.55:45|95:0.16|0.09,apad=pad_dur=0.8,loudnorm=I=-21:TP=-2:LRA=7")

def h(t): return hashlib.sha1(t.encode()).hexdigest()[:10]

def render(job):
    voice, model, text = job
    d = os.path.join(out, voice); os.makedirs(d, exist_ok=True)
    dest = os.path.join(d, h(text) + '.m4a')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'a.wav')
        subprocess.run([PY, '-m', 'piper', '-m', model, '-f', wav, '--length-scale', '1.3', '--noise-scale', '0.45',
                        '--noise-w-scale', '0.55', '--sentence-silence', '0.55'], input=text.encode(), check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', FILTER, '-ac', '1', '-ar', '24000',
                        '-c:a', 'aac', '-b:a', '56k', dest], check=True)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dest]))
    return voice, text, os.path.basename(dest), round(dur, 2)

jobs = [(v, m, t) for t in texts for v, m in voices.items()]
manifest = {'voices': list(voices), 'clips': {}}
with ThreadPoolExecutor(4) as ex:
    for i, (v, t, f, d) in enumerate(ex.map(render, jobs)):
        manifest['clips'].setdefault(t, {})[v] = {'f': f, 'd': d}
        if i % 10 == 0: print(f'{i}/{len(jobs)}', flush=True)
json.dump(manifest, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False)
print('done', len(jobs))
