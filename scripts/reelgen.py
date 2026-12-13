#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Générateur de Reels Only One — moteur de montage.

Principes de rythme, calés sur les Reels qui fonctionnent :
  * une coupe toutes les 3 secondes environ, jamais de plan qui s'éternise ;
  * un fondu enchaîné entre chaque plan, jamais de coupe sèche nue ;
  * un mouvement lent et continu sur chaque plan, pour que rien ne soit figé ;
  * le texte vit sur sa propre piste et peut couvrir plusieurs plans.

Configuration attendue :
{
  "clips":   ["a.mp4", "b.mp4", ...],      # piochés en boucle
  "n_shots": 11,                            # facultatif, sinon calculé
  "shot_dur": 3.2,
  "xfade": 0.45,
  "texts": [ {"at":0.3,"until":4.2,"lines":[{"t":"...","style":"main"}]} ],
  "flash_at": 15.0,                         # facultatif
  "output": "reel.mp4"
}
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT_SOURCES = {
    "poppins-semibold.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-SemiBold.ttf",
    "poppins-light.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Light.ttf",
    "lora-italic.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/lora/Lora-Italic%5Bwght%5D.ttf",
}

BRAND = {"cream": "#FFF7EF", "gold": "#E0C68E", "dark": "#2A1D0D"}
W, H, FPS = 1080, 1920, 30

# marge de recadrage : on travaille 18 % plus grand pour pouvoir bouger dedans
OVER = 1.18
BW, BH = int(W * OVER), int(H * OVER)

SIZES = {"main": 74, "gold": 78, "lora": 74, "sub": 46,
         "kicker": 34, "cta": 86, "mark": 26}

# les fondus, variés mais sobres : rien de clinquant
XFADES = ["fade", "fade", "dissolve", "fade", "slideup",
          "fade", "dissolve", "fade", "wipeleft", "fade", "dissolve"]


def ensure_fonts(folder="fonts"):
    os.makedirs(folder, exist_ok=True)
    for name, url in FONT_SOURCES.items():
        path = os.path.join(folder, name)
        if not os.path.exists(path):
            urllib.request.urlretrieve(url, path)
    return {"semibold": os.path.join(folder, "poppins-semibold.ttf"),
            "light": os.path.join(folder, "poppins-light.ttf"),
            "italic": os.path.join(folder, "lora-italic.ttf")}


def run(cmd):
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError("ffmpeg a échoué :\n" + res.stderr[-2000:])
    return res


def probe_duration(path):
    res = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True)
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

class TextCard:
    def __init__(self, fonts, brand=None):
        self.fonts = fonts
        b = brand or BRAND
        self.cream, self.gold = b["cream"], b["gold"]

    def font(self, kind, size):
        fam = {"main": "semibold", "gold": "semibold", "kicker": "semibold",
               "cta": "semibold", "mark": "semibold", "sub": "light",
               "lora": "italic"}[kind]
        return ImageFont.truetype(self.fonts[fam], size)

    def scrim(self, img, mode):
        grad = Image.new("L", (1, H), 0)
        px = grad.load()
        for y in range(H):
            r = y / H
            if mode == "mid":
                if r < 0.14 or r > 0.88:
                    v = 0
                elif r < 0.22:
                    v = int(118 * (r - 0.14) / 0.08)
                elif r < 0.80:
                    v = 118
                else:
                    v = int(118 * (0.88 - r) / 0.08)
            else:
                if r < 0.30:
                    v = int(158 - 48 * (r / 0.30))
                elif r < 0.62:
                    v = int(110 * (1 - (r - 0.30) / 0.32))
                else:
                    v = 0
            px[0, y] = max(0, min(255, v))
        black = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        black.putalpha(grad.resize((W, H)))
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
        font = self.font(kind, SIZES[kind])
        lines, cur = [], ""
        for w in text.split():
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
        x = (W - width) / 2 if center else 84

        shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
        self._text(ImageDraw.Draw(shadow), x, y + 5, text, font, (0, 0, 0, 220), tracking)
        img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(12)))

        alpha = 190 if kind == "mark" else 255
        self._text(ImageDraw.Draw(img), x, y, text, font, hex_rgb(color, alpha), tracking)
        return img, int(size * 1.22)

    def render(self, block, path):
        img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        mid = block.get("position") == "mid"
        lines = block.get("lines", [])
        if lines:
            img = self.scrim(img, "mid" if mid else "top")

        rendered = []
        for ln in lines:
            kind = ln.get("style", "main")
            txt = ln.get("t", "")
            if kind == "kicker":
                txt = txt.upper()
            for part in self.wrap(txt, kind, W - 168):
                rendered.append((part, kind))

        total_h = sum(int(SIZES[k] * 1.22) + 8 for _, k in rendered)
        y = (H - total_h) / 2 - 60 if mid else 340

        for txt, kind in rendered:
            img, h = self.draw_line(img, txt, kind, y, mid, 11 if kind == "kicker" else 0)
            y += h + 8

        if block.get("bar"):
            d = ImageDraw.Draw(img)
            d.rounded_rectangle([(W - 170) / 2, y + 30, (W + 170) / 2, y + 35],
                                radius=3, fill=hex_rgb(self.gold))
        if block.get("mark"):
            img, _ = self.draw_line(img, block["mark"].upper(), "mark", H - 300, False, 11)
        img.save(path)


# --------------------------------------------------------------------------
# Plans : recadrage, étalonnage, et mouvement lent
# --------------------------------------------------------------------------

def motion_crop(index, dur):
    """Un mouvement lent et continu, de direction différente à chaque plan.

    On a normalisé le plan 18 % plus grand que l'image finale : on se déplace
    dans cette marge. C'est ce qui empêche un plan fixe de paraître mort.
    """
    dx, dy = BW - W, BH - H
    d = max(dur, 0.1)
    moves = [
        ("(%d)*t/%s" % (dx, d), "%d" % (dy // 2)),                     # vers la droite
        ("%d-(%d)*t/%s" % (dx, dx, d), "%d" % (dy // 2)),              # vers la gauche
        ("%d" % (dx // 2), "(%d)*t/%s" % (dy, d)),                     # vers le bas
        ("%d" % (dx // 2), "%d-(%d)*t/%s" % (dy, dy, d)),              # vers le haut
        ("(%d)*t/%s" % (dx, d), "(%d)*t/%s" % (dy, d)),                # diagonale
    ]
    return moves[index % len(moves)]


def cut_shot(clip, start, dur, index, tmp, sat=1.08, con=1.04):
    out = os.path.join(tmp, "seg%02d.mp4" % index)
    x, y = motion_crop(index, dur)
    vf = ("scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d,"
          "crop=%d:%d:x='%s':y='%s',fps=%d,eq=saturation=%s:contrast=%s,"
          "format=yuv420p" % (BW, BH, BW, BH, W, H, x, y, FPS, sat, con))
    src = probe_duration(clip)
    if src <= 0:
        raise RuntimeError("clip illisible : " + clip)
    enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
           "-pix_fmt", "yuv420p", "-an", "-r", str(FPS)]
    if src < dur + 0.2:
        run(["ffmpeg", "-y", "-stream_loop", "-1", "-i", clip, "-t", str(dur),
             "-vf", vf] + enc + [out])
    else:
        begin = min(start, max(0.0, src - dur - 0.1))
        run(["ffmpeg", "-y", "-ss", str(begin), "-t", str(dur), "-i", clip,
             "-vf", vf] + enc + [out])
    return out


# --------------------------------------------------------------------------
# Montage
# --------------------------------------------------------------------------

def build(cfg, verbose=True):
    for binary in ("ffmpeg", "ffprobe"):
        if shutil.which(binary) is None:
            raise RuntimeError(binary + " est introuvable")

    fonts = ensure_fonts(cfg.get("fonts_dir", "fonts"))
    card = TextCard(fonts, cfg.get("brand"))
    tmp = tempfile.mkdtemp(prefix="reelgen_")

    clips = cfg["clips"]
    d = float(cfg.get("shot_dur", 3.2))
    t = float(cfg.get("xfade", 0.45))
    n = int(cfg.get("n_shots") or max(8, len(clips)))
    total = n * d - (n - 1) * t

    try:
        # 1. les plans, chacun avec son mouvement
        segs = []
        for i in range(n):
            clip = clips[i % len(clips)]
            # on entre à un endroit différent à chaque passage sur le même clip
            start = 0.8 + 2.2 * (i // len(clips))
            segs.append(cut_shot(clip, start, d, i, tmp))
        if verbose:
            print("  %d plans de %.1f s, fondus de %.2f s, total %.1f s"
                  % (n, d, t, total))

        # 2. la chaîne de fondus enchaînés
        inputs, filters, prev = [], [], None
        for i, s in enumerate(segs):
            inputs += ["-i", s]
        prev = "0:v"
        for i in range(1, n):
            offset = i * (d - t)
            kind = XFADES[(i - 1) % len(XFADES)]
            filters.append("[%s][%d:v]xfade=transition=%s:duration=%.2f:offset=%.2f[x%d]"
                           % (prev, i, kind, t, offset, i))
            prev = "x%d" % i

        # 3. le flash blanc de bascule, si demandé
        flash = cfg.get("flash_at")
        if flash:
            filters.append(
                "color=c=white:s=%dx%d:r=%d:d=%.2f,format=rgba,"
                "fade=t=in:st=%.2f:d=0.12:alpha=1,fade=t=out:st=%.2f:d=0.22:alpha=1[fl]"
                % (W, H, FPS, total, flash - 0.12, flash))
            filters.append("[%s][fl]overlay=0:0:enable='between(t,%.2f,%.2f)'[fx]"
                           % (prev, flash - 0.18, flash + 0.28))
            prev = "fx"

        # 4. les textes, sur leur propre piste
        n_in = n
        for i, block in enumerate(cfg.get("texts", [])):
            if not (block.get("lines") or block.get("mark")):
                continue
            png = os.path.join(tmp, "txt%02d.png" % i)
            card.render(block, png)
            inputs += ["-loop", "1", "-framerate", str(FPS), "-i", png]
            a = float(block.get("at", 0))
            b = min(float(block.get("until", total)), total)
            f = 0.32
            filters.append("[%d:v]format=rgba,fade=t=in:st=%.2f:d=%.2f:alpha=1,"
                           "fade=t=out:st=%.2f:d=%.2f:alpha=1[o%d]"
                           % (n_in, a, f, max(a, b - f), f, i))
            filters.append("[%s][o%d]overlay=0:0:enable='between(t,%.2f,%.2f)'[t%d]"
                           % (prev, i, a - 0.05, b + 0.05, i))
            prev = "t%d" % i
            n_in += 1

        filters.append("[%s]format=yuv420p[vout]" % prev)

        out = cfg.get("output", "reel.mp4")
        run(["ffmpeg", "-y"] + inputs +
            ["-f", "lavfi", "-t", "%.2f" % total,
             "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
             "-filter_complex", ";".join(filters),
             "-map", "[vout]", "-map", "%d:a" % n_in, "-t", "%.2f" % total,
             "-c:v", "libx264", "-preset", "medium", "-crf", "20",
             "-maxrate", "12M", "-bufsize", "18M",
             "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
             "-r", str(FPS), out])
        return out, total
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage : python3 reelgen.py config.json")
        sys.exit(1)
    conf = json.load(open(sys.argv[1], encoding="utf-8"))
    path, dur = build(conf)
    print("Terminé : %s (%.0f s, %.0f Mo)" % (path, dur, os.path.getsize(path) / 1e6))
