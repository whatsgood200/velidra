"""Assemble the Velidra demo video from captured frames, Kokoro narration and the script.

Run with a Python that has Pillow, numpy and soundfile (docketfold's .venv):
  python video/build.py
Inputs: video/script.json, video/out/audio/<scene>.wav, video/out/frames/*.
Outputs: video/out/velidra.mp4 and video/out/velidra.srt.
Each frame is a real capture of the production app; the only motion is a slow zoom toward the part the narration is about.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from PIL import Image

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "out"
FR = OUT / "frames"
W, H, FPS = 1920, 1080, 25
LEAD, TAIL = 0.6, 0.8          # silence before the first line, pause after each scene
XFADE = 0.35                   # cross-fade between shots, seconds

FULL = (672, 336, 1196)        # whole capture (1344x673)


def shots(scene):
    """(frame, start rect, end rect, share of the scene). Rect = (centre x, centre y, width) in capture pixels."""
    return {
        "01-problem": [("01a-list.jpg", FULL, (640, 420, 900), .55), ("02a-vt2.jpg", FULL, (600, 300, 760), .45)],
        "02-solution": [("07a-picker.jpg", FULL, (780, 280, 640), 1)],
        "03-setup": [("03a-settings.jpg", FULL, (800, 300, 900), .55), ("03b-settings-samples.jpg", FULL, (800, 480, 1000), .45)],
        "04-fake": [("02a-vt2.jpg", (600, 300, 760), (580, 260, 640), .3), ("04a-vt2-verdict.jpg", FULL, (1140, 380, 560), .35),
                    ("04b-vt2-evidence.jpg", (1000, 400, 800), (1140, 440, 520), .35)],
        "05-real": [("05a-vt1-report.jpg", (640, 300, 900), (620, 280, 640), .25), ("05b-vt1-reproduced.jpg", FULL, (620, 420, 760), .25),
                    ("05c-vt1-exploit.jpg", (640, 400, 900), (620, 480, 620), .25), ("05d-vt1-control.jpg", (640, 400, 900), (620, 480, 620), .25)],
        "06-duplicate": [("06a-duplicate.jpg", FULL, (630, 250, 700), 1)],
        "07-agent": [("07a-picker.jpg", FULL, (780, 260, 600), .22), ("07c-needs-approval.jpg", FULL, (1140, 290, 560), .3),
                     ("07d-approve.jpg", (1000, 380, 800), (1140, 420, 540), .2), ("07e-reproduced.jpg", (1000, 380, 800), (1140, 320, 580), .28)],
        "08-fix": [("08a-fix-on.jpg", FULL, (640, 290, 760), .4), ("08b-vt1-fixed.jpg", FULL, (620, 430, 760), .6)],
        "09-hostile": [("09a-vt10.jpg", FULL, (900, 340, 900), .5), ("09b-vt5.jpg", FULL, (900, 330, 900), .5)],
        "10-triage": [("10a-triage.jpg", FULL, (800, 420, 1000), 1)],
        "11-how": [("card-how.png", None, None, 1)],
        "12-next": [("card-next.png", None, None, 1)],
    }[scene]


def rect_box(r):
    cx, cy, w = r
    h = w * 9 / 16
    x0 = min(max(cx - w / 2, 0), 1344 - w)
    y0 = min(max(cy - h / 2, 0), 673 - h)
    return x0, y0, x0 + w, y0 + h


def ease(t):
    return t * t * (3 - 2 * t)


def render_shot(img, a, b, n):
    """Yield n frames zooming from rect a to rect b (cards get a 3% slow push)."""
    for i in range(n):
        t = ease(i / max(n - 1, 1))
        if a is None:
            s = 1 + 0.03 * t
            w, h = W / s, H / s
            box = ((W - w) / 2, (H - h) / 2, (W + w) / 2, (H + h) / 2)
        else:
            ba, bb = rect_box(a), rect_box(b)
            box = tuple(p + (q - p) * t for p, q in zip(ba, bb))
        yield np.asarray(img.resize((W, H), Image.LANCZOS, box=box), dtype=np.uint8)


def main():
    script = json.loads((ROOT / "script.json").read_text(encoding="utf-8"))
    audio, srt, t = [np.zeros(int(24000 * LEAD), np.float32)], [], LEAD
    plan = []
    for sc in script:
        a, sr = sf.read(OUT / "audio" / f"{sc['id']}.wav", dtype="float32")
        dur = len(a) / sr
        # Captions: split the scene's narration time across sentences by length.
        lines = sc["say"]
        total = sum(len(x) for x in lines)
        tt = t
        for line in lines:
            d = dur * len(line) / total
            srt.append((tt, tt + d - 0.05, line))
            tt += d
        audio += [a, np.zeros(int(sr * TAIL), np.float32)]
        plan.append((sc["id"], dur + TAIL + (LEAD if not plan else 0)))
        t += dur + TAIL
    total_s = t
    pcm = np.concatenate(audio)
    sf.write(OUT / "narration.wav", pcm, 24000, subtype="PCM_16")

    def ts(x):
        h, m = int(x // 3600), int(x % 3600 // 60)
        return f"{h:02}:{m:02}:{x % 60:06.3f}".replace(".", ",")
    (OUT / "velidra.srt").write_text("\n".join(f"{i}\n{ts(s)} --> {ts(e)}\n{txt}\n" for i, (s, e, txt) in enumerate(srt, 1)), encoding="utf-8")

    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", "narration.wav",
                           "-vf", "subtitles=velidra.srt:force_style='FontName=Segoe UI,FontSize=13,PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=3,Outline=4,Shadow=0,MarginV=16'",
                           "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                           "-shortest", "-movflags", "+faststart", "velidra.mp4"], stdin=subprocess.PIPE, cwd=OUT)
    prev = None
    written = 0
    for sid, dur in plan:
        for name, a, b, share in shots(sid):
            img = Image.open(FR / name).convert("RGB")
            n = max(int(round(dur * share * FPS)), 1)
            for k, frame in enumerate(render_shot(img, a, b, n)):
                if prev is not None and k < int(XFADE * FPS):
                    al = (k + 1) / (XFADE * FPS)
                    frame = (frame * al + prev * (1 - al)).astype(np.uint8)
                ff.stdin.write(frame.tobytes())
                written += 1
                last = frame
            prev = last
    ff.stdin.close()
    ff.wait()
    print(f"video {written / FPS:.1f}s, narration {total_s:.1f}s, captions {len(srt)}")


if __name__ == "__main__":
    main()
