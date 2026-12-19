"""Title cards for the Velidra video, in the project's paper-and-ink tokens (design/tokens.css)."""
from PIL import Image, ImageDraw, ImageFont
import sys
W, H = 1920, 1080
GROUND, INK, INK2, INK3, LINE, ACCENT = "#f4f2ec", "#16150f", "#4a473d", "#6a665a", "#ddd9cc", "#1f6f5c"
F = "C:/Windows/Fonts/"
disp = lambda s: ImageFont.truetype(F + "georgia.ttf", s)
body = lambda s: ImageFont.truetype(F + "segoeui.ttf", s)
bodyb = lambda s: ImageFont.truetype(F + "segoeuib.ttf", s)
mono = lambda s: ImageFont.truetype(F + "consola.ttf", s)

def base(label):
    im = Image.new("RGB", (W, H), GROUND); d = ImageDraw.Draw(im)
    d.text((140, 120), label, font=mono(28), fill=INK3)
    return im, d

def how(out):
    im, d = base("HOW IT WORKS")
    d.text((140, 175), "Forge app, replay service, no model in the verdict", font=disp(64), fill=INK)
    rows = [("rovo:agentConnector", "assignable agent, A2A 1.0, streaming"),
            ("jira:issueContext", "verdict and evidence on every work item"),
            ("jira:projectPage", "triage queue for the space"),
            ("jira:projectSettingsPage", "verified target, test accounts"),
            ("Cloudflare Worker + D1", "replays, Forge token checked on every call")]
    y = 320
    for a, b in rows:
        d.text((140, y), a, font=mono(34), fill=ACCENT); d.text((140, y + 46), b, font=body(32), fill=INK2); y += 106
    d.line((1060, 320, 1060, 840), fill=LINE, width=2)
    stats = [("0", "false \u201cReproduced\u201d on 21 reports it had never seen"),
             ("0 of 49", "curl\u2019s published AI slop reports marked Reproduced"),
             ("133", "automated tests, an attack test per threat")]
    y = 320
    for n, t in stats:
        d.text((1130, y - 10), n, font=bodyb(100), fill=INK); d.text((1130, y + 112), t, font=body(30), fill=INK2); y += 175
    im.save(out)

def nxt(out):
    im, d = base("WHAT IS NEXT")
    y = 190
    for t in ["Connect your own staging target", "Open redirect and time-based SQL injection replays", "Reports from Jira Service Management portals"]:
        d.text((140, y), t, font=disp(60), fill=INK); y += 105
    d.line((140, 540, 1780, 540), fill=LINE, width=2)
    d.text((140, 580), "Velidra", font=disp(110), fill=INK)
    d.text((140, 720), "Assign a vulnerability report in Jira. Velidra replays it and shows the proof.", font=body(38), fill=INK2)
    d.text((140, 790), "Codegeist 2026  \u00b7  Apps for Software Teams  \u00b7  Built on Forge and Rovo", font=mono(28), fill=INK3)
    im.save(out)

how("video/out/frames/card-how.png"); nxt("video/out/frames/card-next.png")
