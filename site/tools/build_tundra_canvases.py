#!/usr/bin/env python3
"""Build the public Tundra-on-Ampere teaching-canvas matrix.

Reads a private unified staging tree (9 builders x 3 skills x 3 prompts, minus
the excluded app task) plus the curated public metadata in
data-src/tundra-canvases.json, and writes:

  - site/live/tundra/<model>/<skill>/<prompt>/...  (unedited canvas files)
  - site/frames/tundra/<model>/<skill>/<prompt>.webp (phone screenshots)
  - site/live/tundra/catalog.json                  (matrix metadata)

Deterministic: stable ordering, no timestamps, so a rebuild over the same
inputs produces byte-identical output. A strict privacy scan runs before any
file is written and refuses to publish when any canvas text, catalog string or
published path carries a private identifier.

Usage:
  python3 site/tools/build_tundra_canvases.py --dist <staging-tree>
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys

from PIL import Image

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CURATION = os.path.join(REPO_ROOT, "data-src", "tundra-canvases.json")
LIVE_OUT = os.path.join(REPO_ROOT, "site", "live", "tundra")
FRAMES_OUT = os.path.join(REPO_ROOT, "site", "frames", "tundra")
PHONE_WEBP_QUALITY = 82

TEXT_EXTS = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".md", ".xml", ".csv"}

def _d(*codes: int) -> str:
    return "".join(chr(c) for c in codes)


# Strict rules for the tundra tree (no astronomy exemption: these canvases are
# about GPUs, not planets). Tokens are assembled from character codes so this
# public script carries no private identifier of its own.
_HOSTS = "|".join([_d(115, 97, 116, 117, 114, 110), _d(116, 105, 116, 97, 110), _d(112, 108, 117, 116, 111)])
_NET = _d(109, 101, 115, 104)
_SRV = _d(115, 114, 118)
_VARP = _d(118, 97, 114)
_HOMEP = _d(104, 111, 109, 101)
_STOCK = _d(115, 116, 111, 99, 107)
_ORACLE = _d(111, 114, 97, 99, 108, 101)
PRIVACY_RULES = [
    ("house-host", re.compile(r"\b(?:" + _HOSTS + r")\b", re.I)),
    ("net-name", re.compile(r"\b[a-z0-9-]+\." + _NET + r"\b", re.I)),
    ("rfc1918", re.compile(r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b")),
    ("net-ip", re.compile(r"\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b")),
    ("local-path", re.compile(r"(?<![\w])/(?:" + _SRV + "|" + _VARP + "|" + _HOMEP + r")(?:/|\b)")),
    ("private-desk", re.compile(r"\b" + _STOCK + r"[\s_-]+" + _ORACLE + r"\b", re.I)),
    ("session-id", re.compile(r"\b\d{8}_\d{6}_[0-9a-f]{6,}\b|\blocal-[0-9a-f]{16,}\b")),
    ("credential", re.compile(
        r"BEGIN [A-Z ]*PRIVATE KEY"
        r"|(?:api[_-]?key|secret|bearer|password|token)\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{16,}"
        r"|(?:sk|ghp|gho|xai|hf|gsk)-[A-Za-z0-9_\-]{16,}", re.I)),
]


def scan_text(text: str) -> list[str]:
    hits = []
    for name, rx in PRIVACY_RULES:
        m = rx.search(text)
        if m:
            hits.append(f"{name}:{m.group(0)}")
    return hits


def walk_sorted(root: str):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for fn in sorted(filenames):
            yield os.path.join(dirpath, fn)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", required=True, help="private unified staging tree")
    ap.add_argument("--curation", default=CURATION)
    args = ap.parse_args()

    with open(args.curation, encoding="utf-8") as f:
        cur = json.load(f)
    models = cur["models"]
    skills = cur["skills"]
    prompts = cur["prompts"]
    cells = cur["cells"]
    if len(models) != 9 or len(skills) != 3 or len(prompts) != 3 or len(cells) != 81:
        raise SystemExit("ERROR: curation must define 9 models x 3 skills x 3 prompts = 81 cells")
    seen = set()
    for c in cells:
        key = (c["model"], c["skill"], c["prompt"])
        if key in seen:
            raise SystemExit(f"ERROR: duplicate cell {key}")
        seen.add(key)
    if len(seen) != 81:
        raise SystemExit("ERROR: cell grid is incomplete")

    dist_canvases = os.path.join(args.dist, "canvases")
    dist_shots = os.path.join(args.dist, "shots")

    # Plan first, write later: nothing touches site/ until every input and privacy check passes.
    plan_canvases = []  # (src_dir, dst_dir, rels)
    plan_shots = []     # (src_png, dst_webp)
    catalog_cells = []
    for c in cells:
        mid, sid, pid = c["model"], c["skill"], c["prompt"]
        src_dir = os.path.join(dist_canvases, mid, sid, pid)
        has_artifact = os.path.isfile(os.path.join(src_dir, "index.html"))
        if c["status"] == "no-artifact":
            if has_artifact:
                raise SystemExit(f"ERROR: {mid}/{sid}/{pid} marked no-artifact but has index.html")
            catalog_cells.append({
                "model": mid, "skill": sid, "prompt": pid,
                "status": c["status"], "label": c["label"], "note": c["note"],
                "canvas": None, "phone": None,
            })
            continue
        if not has_artifact:
            raise SystemExit(f"ERROR: {mid}/{sid}/{pid} is missing index.html in {src_dir}")
        rels = []
        for src in walk_sorted(src_dir):
            rel = os.path.relpath(src, src_dir)
            if rel in (".DS_Store",):
                continue
            if "__MACOSX" in rel.split(os.sep):
                continue
            rels.append(rel)
            # privacy scan on every published text file and every filename
            if scan_text(rel):
                raise SystemExit(f"PRIVACY FAIL: {mid}/{sid}/{pid}/{rel}")
            if os.path.splitext(rel)[1].lower() in TEXT_EXTS:
                with open(src, encoding="utf-8", errors="replace") as f:
                    hits = scan_text(f.read())
                if hits:
                    raise SystemExit(f"PRIVACY FAIL: {mid}/{sid}/{pid}/{rel}: {hits[:3]}")
        plan_canvases.append((src_dir, os.path.join(LIVE_OUT, mid, sid, pid), rels))

        phone_src = os.path.join(dist_shots, mid, sid, pid, "phone.png")
        phone_rel = None
        if os.path.isfile(phone_src):
            phone_rel = f"frames/tundra/{mid}/{sid}/{pid}.webp"
            plan_shots.append((phone_src, os.path.join(FRAMES_OUT, mid, sid, f"{pid}.webp")))
        catalog_cells.append({
            "model": mid, "skill": sid, "prompt": pid,
            "status": c["status"], "label": c["label"], "note": c["note"],
            "canvas": f"live/tundra/{mid}/{sid}/{pid}/index.html",
            "phone": phone_rel,
        })

    catalog = {
        "title": cur["title"],
        "description": cur["description"],
        "blind_perm": cur["blind_perm"],
        "models": [{"id": m["id"], "label": m["label"]} for m in models],
        "skills": [{"id": s["id"], "label": s["label"], "summary": s["summary"]} for s in skills],
        "prompts": [{"id": p["id"], "label": p["label"], "desc": p["desc"]} for p in prompts],
        "cells": catalog_cells,
    }
    catalog_text = json.dumps(catalog, indent=1, ensure_ascii=False) + "\n"
    hits = scan_text(catalog_text)
    if hits:
        raise SystemExit(f"PRIVACY FAIL: catalog.json: {hits[:3]}")
    for m in models:
        if scan_text(m["label"]) or scan_text(m["id"]):
            raise SystemExit(f"PRIVACY FAIL: model entry {m['id']}")

    # Write clean generated trees.
    for out in (LIVE_OUT, FRAMES_OUT):
        if os.path.isdir(out):
            shutil.rmtree(out)
    os.makedirs(LIVE_OUT, exist_ok=True)
    os.makedirs(FRAMES_OUT, exist_ok=True)

    n_files = 0
    for src_dir, dst_dir, rels in plan_canvases:
        os.makedirs(dst_dir, exist_ok=True)
        for rel in rels:
            src = os.path.join(src_dir, rel)
            dst = os.path.join(dst_dir, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            n_files += 1

    for src, dst in plan_shots:
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with Image.open(src) as im:
            im.save(dst, "WEBP", quality=PHONE_WEBP_QUALITY, method=4)

    with open(os.path.join(LIVE_OUT, "catalog.json"), "w", encoding="utf-8") as f:
        f.write(catalog_text)

    counts = {s: sum(1 for c in cells if c["status"] == s) for s in ("pass", "fail", "no-artifact")}
    print(f"tundra canvases: {len(plan_canvases)} canvases ({n_files} files), {len(plan_shots)} phone shots, "
          f"{len(catalog_cells)} cells ({counts})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
