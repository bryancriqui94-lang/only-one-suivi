#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Montage automatique d'un Reel Only One.

Enchaîne : lecture de la publication dans Supabase, recherche des plans sur
Pixabay, téléchargement, montage avec reelgen, envoi du MP4 dans Supabase
Storage, puis mise à jour de la fiche.

Variables d'environnement attendues :
    PIXABAY_KEY            clé API Pixabay
    SUPABASE_URL           https://xxxx.supabase.co
    SUPABASE_SERVICE_KEY   clé service_role
    PUBLICATION_ID         facultatif : une fiche précise, sinon la prochaine
"""

import hashlib
import json
import os
import random
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import reelgen  # noqa: E402

PIXABAY_KEY = os.environ.get("PIXABAY_KEY", "")
SB_URL = (os.environ.get("SUPABASE_URL")
          or "https://wxizyfzqbgdyevbkagam.supabase.co").rstrip("/")
SB_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
PUB_ID = os.environ.get("PUBLICATION_ID", "").strip()

CLIPS_DIR = "clips_tmp"
BUCKET = "reels"

# Les plans sont piochés loin dans les résultats : les premiers sont dans
# tous les Reels de la planète.
PICK_FROM, PICK_TO = 8, 40


# --------------------------------------------------------------------------
# Supabase
# --------------------------------------------------------------------------

def sb(path, method="GET", body=None, headers=None, raw=False):
    url = SB_URL + path
    data = None
    h = {"apikey": SB_KEY, "Authorization": "Bearer " + SB_KEY}
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=120) as r:
        payload = r.read()
    if raw:
        return payload
    return json.loads(payload) if payload else None


def fetch_publication():
    """La fiche demandée, sinon la prochaine à monter."""
    if PUB_ID:
        q = "/rest/v1/docs?col=eq.reels&id=eq.%s&select=id,data" % urllib.parse.quote(PUB_ID)
        rows = sb(q)
        if not rows:
            raise SystemExit("Publication introuvable : " + PUB_ID)
        return rows[0]

    rows = sb("/rest/v1/docs?col=eq.reels&select=id,data&limit=500")
    todo = []
    for r in rows:
        d = r.get("data") or {}
        if (d.get("type") or "Reel") != "Reel":
            continue
        if d.get("statut") in ("Publié", "Monté"):
            continue
        if not (d.get("motsCles") or d.get("concept") or d.get("hook")):
            continue
        todo.append(r)
    if not todo:
        raise SystemExit("Rien à monter : toutes les fiches sont déjà montées ou publiées.")
    todo.sort(key=lambda r: (r["data"].get("ordre") or r["data"].get("num") or 9999))
    return todo[0]


def used_clip_ids():
    rows = sb("/rest/v1/docs?col=eq.reels&select=data")
    used = set()
    for r in rows:
        for cid in (r.get("data") or {}).get("clipsUtilises") or []:
            used.add(str(cid))
    return used


# --------------------------------------------------------------------------
# Pixabay
# --------------------------------------------------------------------------

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")


def pixabay_search(query, per_page=50):
    url = ("https://pixabay.com/api/videos/?key=%s&q=%s&per_page=%d"
           "&safesearch=true&order=popular"
           % (PIXABAY_KEY, urllib.parse.quote(query), per_page))
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "application/json",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read()).get("hits", [])
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = e.read().decode("utf-8", "replace")[:200]
        except Exception:
            pass
        print("    recherche « %s » : HTTP %s %s" % (query, e.code, detail))
        return []
    except Exception as e:
        print("    recherche « %s » : %s" % (query, e))
        return []


def pick_clip(query, used, taken):
    """Choisit un plan non déjà utilisé, loin dans les résultats."""
    hits = pixabay_search(query)
    if not hits:
        return None
    pool = hits[PICK_FROM:PICK_TO] or hits
    random.shuffle(pool)
    for hit in pool:
        vid = str(hit.get("id"))
        if vid in used or vid in taken:
            continue
        files = hit.get("videos") or {}
        # on prend la meilleure définition disponible sous la 4K
        for q in ("large", "medium", "small", "tiny"):
            f = files.get(q) or {}
            if f.get("url") and (f.get("height") or 0) >= 720:
                return {"id": vid, "url": f["url"],
                        "page": hit.get("pageURL", ""), "query": query}
        f = files.get("medium") or files.get("small") or {}
        if f.get("url"):
            return {"id": vid, "url": f["url"],
                    "page": hit.get("pageURL", ""), "query": query}
    return None


def download(clip, index):
    os.makedirs(CLIPS_DIR, exist_ok=True)
    path = os.path.join(CLIPS_DIR, "plan%02d_%s.mp4" % (index, clip["id"]))
    req = urllib.request.Request(clip["url"], headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=180) as r, open(path, "wb") as f:
        f.write(r.read())
    return path


# --------------------------------------------------------------------------
# Du brief au storyboard
# --------------------------------------------------------------------------

def split_body(data):
    """Les lignes du corps : les slides si elles existent, sinon le concept."""
    slides = data.get("slides")
    if isinstance(slides, list) and slides:
        return [str(s).strip() for s in slides if str(s).strip()][:5]
    txt = (data.get("concept") or "").strip()
    if not txt:
        return []
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+|\n+", txt) if p.strip()]
    return parts[:5]


def keywords_for(data, n):
    """n termes de recherche. Les mots clés de la fiche d'abord."""
    kw = data.get("motsCles")
    if isinstance(kw, str):
        kw = [k.strip() for k in kw.split(",") if k.strip()]
    if not isinstance(kw, list) or not kw:
        kw = ["alsace village", "luxury travel", "fine dining table",
              "road trip europe", "hotel room luxury"]
    kw = [str(k) for k in kw if str(k).strip()]
    return [kw[i % len(kw)] for i in range(n)]


TARGET = 36.0          # Instagram recommande 30 à 90 secondes
MIN_TOTAL = 31.0


def storyboard(data, clips):
    """Gabarit universel : accroche, corps, question, boucle.

    Les durées s'ajustent au nombre de lignes pour viser la fenêtre
    recommandée par Instagram, quelle que soit la longueur du brief.
    """
    body = split_body(data)
    cta = (data.get("cta") or "").strip()

    hook_d, cta_d, loop_d = 4.0, 6.0 if cta else 0.0, 4.0
    fixed = hook_d + cta_d + loop_d
    body_d = max(3.5, min(6.5, (TARGET - fixed) / len(body))) if body else 0.0

    total = fixed + body_d * len(body)
    if total < MIN_TOTAL:                       # brief très court : on étire la fin
        manque = MIN_TOTAL - total
        loop_d += min(3.0, manque)
        if cta_d:
            cta_d += max(0.0, manque - 3.0)

    shots = [{
        "clip": clips[0], "in": 1.0, "dur": hook_d,
        "text": {"lines": [{"t": data.get("hook", ""), "style": "main"}]},
    }]
    for i, line in enumerate(body):
        shots.append({
            "clip": clips[(i + 1) % len(clips)], "in": 1.5, "dur": round(body_d, 1),
            "text": {"lines": [{"t": line, "style": "main"}]},
        })
    if cta:
        shots.append({
            "clip": clips[-1], "in": 2.0, "dur": round(cta_d, 1),
            "text": {"position": "mid", "bar": True, "mark": "Only One",
                     "lines": [{"t": cta, "style": "cta"}], "in": 0.45},
        })
    shots.append({
        "clip": clips[0], "in": 1.0, "dur": round(loop_d, 1),
        "text": {"mark": "Only One", "lines": []},
    })
    return shots


# --------------------------------------------------------------------------
# Envoi
# --------------------------------------------------------------------------

def upload(path, name):
    with open(path, "rb") as f:
        blob = f.read()
    sb("/storage/v1/object/%s/%s" % (BUCKET, name), method="POST", body=blob,
       headers={"Content-Type": "video/mp4", "x-upsert": "true"}, raw=True)
    return "%s/storage/v1/object/public/%s/%s" % (SB_URL, BUCKET, name)


def main():
    for var, val in (("PIXABAY_KEY", PIXABAY_KEY), ("SUPABASE_URL", SB_URL),
                     ("SUPABASE_SERVICE_KEY", SB_KEY)):
        if not val:
            raise SystemExit("Secret manquant : " + var)

    row = fetch_publication()
    data = row["data"] or {}
    print("Publication : %s — %s" % (row["id"], (data.get("hook") or "")[:70]))

    n_clips = 2 + len(split_body(data))
    queries = keywords_for(data, n_clips)
    print("Recherche de %d plans : %s" % (n_clips, ", ".join(queries)))

    used, taken, clips, credits = used_clip_ids(), set(), [], []
    for i, q in enumerate(queries):
        clip = pick_clip(q, used, taken)
        if not clip:
            print("    aucun plan pour « %s », on réutilise le précédent" % q)
            continue
        taken.add(clip["id"])
        path = download(clip, i)
        clips.append(path)
        credits.append({"id": clip["id"], "page": clip["page"], "query": q})
        print("    plan %d : Pixabay %s (%s)" % (i + 1, clip["id"], q))
        time.sleep(0.7)   # on reste très en dessous des 100 requêtes par minute

    if not clips:
        raise SystemExit(
            "Aucun plan trouvé. Si toutes les recherches renvoient HTTP 403, "
            "la clé Pixabay est refusée : vérifie le secret PIXABAY_KEY.")

    cfg = {
        "output": "reel.mp4",
        "fonts_dir": "fonts",
        "shots": storyboard(data, clips),
    }
    print("Montage")
    path, total = reelgen.build(cfg)
    size = os.path.getsize(path)
    print("  %.0f s, %.1f Mo" % (total, size / 1e6))

    name = "%s-%s.mp4" % (row["id"], hashlib.sha1(str(time.time()).encode()).hexdigest()[:6])
    url = upload(path, name)
    print("En ligne : " + url)

    patch = dict(data)
    patch.update({
        "statut": "Monté",
        "videoUrl": url,
        "dureeVideo": round(total),
        "clipsUtilises": [c["id"] for c in credits],
        "sourcesPlans": credits,
        "monteLe": time.strftime("%Y-%m-%d"),
    })
    sb("/rest/v1/docs?col=eq.reels&id=eq.%s" % urllib.parse.quote(row["id"]),
       method="PATCH", body={"data": patch},
       headers={"Prefer": "return=minimal"})
    print("Fiche mise à jour, statut Monté.")


if __name__ == "__main__":
    main()
