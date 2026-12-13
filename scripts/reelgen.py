#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Générateur de Reels Only One — moteur de montage.

Prend une liste de plans (chemin du clip, point d'entrée, durée, texte) et
produit un MP4 vertical 1080x1920 aux couleurs Only One, prêt à publier.

Utilisable seul :
    python3 reelgen.py config.json

ou importé :
    from reelgen import build
    build(config_dict)

Dépendances : ffmpeg, ffprobe, Pillow.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

from PIL import Image, ImageDraw, ImageFilter, ImageFont

# --------------------------------------------------------------------------
# Polices, téléchargées une seule fois
# --------------------------------------------------------------------------

FONT_SOURCES = {
    "poppins-semibold.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-SemiBold.ttf",
    "poppins-light.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Light.ttf",
    "lora-italic.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/lora/Lora-Italic%5Bwght%5D.ttf",
}

BRAND = {"cream": "#FFF7EF", "gold": "#E0C68E", "dark": "#2A1D0D"}


def ensure_fonts(folder="fonts"):
    os.makedirs(folder, exist_ok=True)
    for name, url in FONT_SOURCES.items():
        path = os.path.join(folder, name)
        if not os.path.exists(path):
            urllib.request.urlretrieve(url, path)
    return {
        "semibold": os.path.join(folder, "poppins-semibold.ttf"),
        "light": os.path.join(folder, "poppins-light.ttf"),
        "italic": os.path.join(folder, "lora-italic.ttf"),
    }


# --------------------------------------------------------------------------
# Utilitaires
# --------------------------------------------------------------------------

def run(cmd):
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError("ffmpeg a échoué :\n" + res.stderr[-1500:])
    return res


def probe_duration(path):
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", path], capture_output=True, text=True)
    try:
        return float(res.stdout.strip())
    except ValueError:
        return 0.0


def hex_rgb(h, alpha=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


# --------------------------------------------------------------------------
# Cartes de texte
# --------------------------------------------------------------------------

SIZES = {"main": 74, "gold": 78, "lora": 74, "sub": 46,
         "kicker": 34, "cta": 86, "mark": 26}


class TextCard:
    def __init__(self, cfg, fonts):
        self.W, self.H = cfg["width"], cfg["height"]
        self.cream = cfg["brand"]["cream"]
        self.gold = cfg["brand"]["gold"]
        self.fonts = fonts

    def font(self, kind, size):
        fam = {"main": "semibold", "gold": "semibold", "kicker": "semibold",
               "cta": "semibold", "mark": "semibold", "sub": "light",
               "lora": "italic"}[kind]
        return ImageFont.truetype(self.fonts[fam], size)

    def scrim(self, img, mode):
        grad = Image.new("L", (1, self.H), 0)
        px = grad.load()
        for y in range(self.H):
            r = y / self.H
            if mode == "mid":
                if r < 0.14 or r > 0.88:
                    v = 0
                elif r < 0.22:
                    v = int(115 * (r - 0.14) / 0.08)
                elif r < 0.80:
                    v = 115
                else:
                    v = int(115 * (0.88 - r) / 0.08)
            else:
                if r < 0.30:
                    v = int(156 - (156 - 110) * (r / 0.30))
                elif r < 0.62:
                    v = int(110 * (1 - (r - 0.30) / 0.32))
                else:
                    v = 0
            px[0, y] = max(0, min(255, v))
        grad = grad.resize((self.W, self.H))
        black = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 255))
        black.putalpha(grad)
        return Image.alpha_composite(img, black)

    @staticmethod
    def _text(draw, x, y, text, font, fill, tracking):
        if not tracking:
            draw.text((x, y), text, font=font, fill=fill)
            return
        for ch in text:
            draw.text((x, y), ch, font=font, fill=fill)
            x += font.getlength(ch) + tracking

    def wrap(self, text, kind, max_w):
        """Coupe une ligne trop longue en plusieurs lignes."""
        font = self.font(kind, SIZES[kind])
        words, lines, cur = text.split(), [], ""
        for w in words:
            trial = (cur + " " + w).strip()
            if font.getlength(trial) <= max_w or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines

    def draw_line(self, img, text, kind, y, center, tracking):
        size = SIZES[kind]
        font = self.font(kind, size)
        color = self.gold if kind in ("gold", "lora", "kicker") else self.cream
        if tracking:
            width = sum(font.getlength(c) + tracking for c in text) - tracking
        else:
            width = font.getlength(text)
        x = (self.W - width) / 2 if center else 84

        shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
        self._text(ImageDraw.Draw(shadow), x, y + 5, text, font, (0, 0, 0, 215), tracking)
        shadow = shadow.filter(ImageFilter.GaussianBlur(12))
        img = Image.alpha_composite(img, shadow)

        alpha = 190 if kind == "mark" else 255
        self._text(ImageDraw.Draw(img), x, y, text, font, hex_rgb(color, alpha), tracking)
        return img, int(size * 1.22)

    def render(self, block, path):
        img = Image.new("RGBA", (self.W, self.H), (0, 0, 0, 0))
        mid = block.get("position") == "mid"
        lines = block.get("lines", [])
        if lines:
            img = self.scrim(img, "mid" if mid else "top")

        # mise en page verticale, centrée au milieu de l'écran si position=mid
        rendered = []
        for ln in lines:
            kind = ln.get("style", "main")
            txt = ln.get("t", "")
            if kind == "kicker":
                txt = txt.upper()
            for part in self.wrap(txt, kind, self.W - 168):
                rendered.append((part, kind))

        total_h = sum(int(SIZES[k] * 1.22) + 8 for _, k in rendered)
        y = (self.H - total_h) / 2 - 60 if mid else 360

        for txt, kind in rendered:
            tracking = 11 if kind == "kicker" else 0
            img, h = self.draw_line(img, txt, kind, y, mid, tracking)
            y += h + 8

        if block.get("bar"):
            d = ImageDraw.Draw(img)
            bw, bh = 170, 5
            d.rounded_rectangle([(self.W - bw) / 2, y + 30, (self.W + bw) / 2, y + 30 + bh],
                                radius=3, fill=hex_rgb(self.gold))

        if block.get("mark"):
            img, _ = self.draw_line(img, block["mark"].upper(), "mark",
                                    self.H - 300, False, 11)
        img.save(path)


# --------------------------------------------------------------------------
# Montage
# --------------------------------------------------------------------------

VF = ("scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
      "fps={fps},eq=saturation={sat}:contrast={con},format=yuv420p")

ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "17",
       "-pix_fmt", "yuv420p", "-an"]


def cut_shot(shot, cfg, tmp, index):
    w, h, fps = cfg["width"], cfg["height"], cfg["fps"]
    sat, con = cfg.get("saturation", 1.07), cfg.get("contrast", 1.03)
    out = os.path.join(tmp, "seg%02d.mp4" % index)
    src_dur = probe_duration(shot["clip"])
    if src_dur <= 0:
        raise RuntimeError("clip illisible : " + shot["clip"])
    start = min(shot.get("in", 0), max(0.0, src_dur - shot["dur"] - 0.1))
    # si le clip est plus court que le plan voulu, on le boucle
    if src_dur < shot["dur"]:
        run(["ffmpeg", "-y", "-stream_loop", "-1", "-i", shot["clip"],
             "-t", str(shot["dur"]),
             "-vf", VF.format(w=w, h=h, fps=fps, sat=sat, con=con)] + ENC + [out])
    else:
        run(["ffmpeg", "-y", "-ss", str(start), "-t", str(shot["dur"]),
             "-i", shot["clip"],
             "-vf", VF.format(w=w, h=h, fps=fps, sat=sat, con=con)] + ENC + [out])
    return out


def build(cfg, verbose=True):
    cfg.setdefault("width", 1080)
    cfg.setdefault("height", 1920)
    cfg.setdefault("fps", 30)
    cfg.setdefault("brand", BRAND)

    for binary in ("ffmpeg", "ffprobe"):
        if shutil.which(binary) is None:
            raise RuntimeError(binary + " est introuvable")

    fonts = ensure_fonts(cfg.get("fonts_dir", "fonts"))
    card = TextCard(cfg, fonts)
    tmp = tempfile.mkdtemp(prefix="reelgen_")

    try:
        segments, timeline, t = [], [], 0.0
        for i, shot in enumerate(cfg["shots"]):
            segments.append(cut_shot(shot, cfg, tmp, i))
            timeline.append((t, t + shot["dur"], shot))
            t += shot["dur"]
        total = t
        if verbose:
            print("  %d plans, %.1f s" % (len(segments), total))

        listfile = os.path.join(tmp, "list.txt")
        with open(listfile, "w", encoding="utf-8") as f:
            for s in segments:
                f.write("file '%s'\n" % s)
        base = os.path.join(tmp, "base.mp4")
        run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", listfile,
             "-c", "copy", base])

        overlays = []
        for i, (start, end, shot) in enumerate(timeline):
            block = shot.get("text")
            if not block or not (block.get("lines") or block.get("mark")):
                continue
            png = os.path.join(tmp, "txt%02d.png" % i)
            card.render(block, png)
            overlays.append((png,
                             start + block.get("in", 0.35),
                             end - block.get("out", 0.25)))

        inputs, filters, prev = [], [], "0:v"
        for i, (png, a, b) in enumerate(overlays):
            inputs += ["-loop", "1", "-framerate", str(cfg["fps"]), "-i", png]
            idx = i + 1
            filters.append(
                "[%d:v]format=rgba,fade=t=in:st=%.2f:d=0.30:alpha=1,"
                "fade=t=out:st=%.2f:d=0.30:alpha=1[o%d]" % (idx, a, b - 0.30, i))
            filters.append(
                "[%s][o%d]overlay=0:0:enable='between(t,%.2f,%.2f)'[v%d]"
                % (prev, i, a - 0.05, b + 0.05, i))
            prev = "v%d" % i

        flash = cfg.get("flash_at")
        if flash:
            filters.append(
                "color=c=white:s=%dx%d:r=%d:d=%s,format=rgba,"
                "fade=t=in:st=%.2f:d=0.14:alpha=1,fade=t=out:st=%.2f:d=0.24:alpha=1[fl]"
                % (cfg["width"], cfg["height"], cfg["fps"], total, flash - 0.14, flash))
            filters.append("[%s][fl]overlay=0:0:enable='between(t,%.2f,%.2f)'[vx]"
                           % (prev, flash - 0.20, flash + 0.30))
            prev = "vx"
        filters.append("[%s]format=yuv420p[vout]" % prev)

        out = cfg.get("output", "reel.mp4")
        run(["ffmpeg", "-y", "-i", base] + inputs +
            ["-f", "lavfi", "-t", str(total),
             "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
             "-filter_complex", ";".join(filters),
             "-map", "[vout]", "-map", "%d:a" % (len(overlays) + 1),
             "-t", str(total),
             "-c:v", "libx264", "-preset", "slow", "-crf", "20",
             "-maxrate", "13M", "-bufsize", "20M",
             "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
             "-r", str(cfg["fps"]), out])
        return out, total
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage : python3 reelgen.py config.json")
        sys.exit(1)
    conf = json.load(open(sys.argv[1], encoding="utf-8"))
    path, dur = build(conf)
    print("Terminé : %s (%.0f s, %.0f Mo)"
          % (path, dur, os.path.getsize(path) / 1e6))
