#!/usr/bin/env python3
"""Deterministic Canon-to-JSON v2 pipeline for agentic-model-testing.

Reads:
  1. Repo historical baselines (zero data loss):
     - reports/dashboard/data.json
     - data-src/history.json   (legacy build inputs, deliberately outside the deploy)
     - data-src/curated.json
     - data-src/deep.json
     - oneshots/*/grades.tsv + existing site/frames/ & site/live/
  2. Curated deterministic overlay (a build input, not a deploy file):
     - data-src/curation.json
  3. Read-only lab canon (when --lab-dir is available and --repo-only is not set):
     - Canonical grade TSVs via `git -C <lab_dir> show <canon-ref>:<path>`
     - Read-only structured telemetry (mm-driver.json, driver.json, meta.json, harness-identity.json)
       and visual artifacts (orrery.svg, page.html, frames/frame-*.png, work/labyrinth.json)
       strictly for allow-listed graded case IDs (Tests 1-11 + 2T only).

Writes:
  - site/data/v2/{manifest,models,runs,showcases,benchmarks,editorial}.json
  - Newly synced safe visual assets under site/frames/, site/live/, site/live/labyrinth/<case>/labyrinth.json

Usage:
  python3 -I site/tools/sync_canon.py [--lab-dir PATH] [--repo-only] [--timestamp ISO] [--skip-media]
"""

from __future__ import annotations

import argparse
import collections
import csv
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
from typing import Any

SCHEMA_VERSION = "2.0.0"
# Model ids proven hosted by lab telemetry (endpoint/provider/driver mode). Filled
# during run merging and consumed when model records are built.
HOSTED_MODELS: set[str] = set()
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SITE_DIR = os.path.join(REPO_ROOT, "site")
V2_DIR = os.path.join(SITE_DIR, "data", "v2")
DATA_SRC_DIR = os.path.join(REPO_ROOT, "data-src")


def repo_data_file(name: str) -> str:
    """Legacy build inputs moved from site/data/ to data-src/; accept either layout."""
    for base in (DATA_SRC_DIR, os.path.join(SITE_DIR, "data")):
        p = os.path.join(base, name)
        if os.path.isfile(p):
            return p
    return os.path.join(SITE_DIR, "data", name)


def curation_file() -> str:
    """Resolve the curation overlay, which is a build input and must not ship.

    Curating in site/data/ put the file on Pages (site/. is deployed wholesale), so it
    lives in data-src/ now. Refuse to build when the old deployed copy is still around:
    two copies drift, and the stale one would keep publishing.
    """
    deployed = os.path.join(SITE_DIR, "data", "curation.json")
    if os.path.isfile(deployed):
        raise SystemExit(
            "ERROR: site/data/curation.json is a deployed build input. Move it to "
            "data-src/curation.json and regenerate; the deploy root must stay data-only."
        )
    p = os.path.join(DATA_SRC_DIR, "curation.json")
    if not os.path.isfile(p):
        raise SystemExit("ERROR: data-src/curation.json is missing (it is required to build).")
    return p
REPO_URL = "https://github.com/alexderz/agentic-model-testing"
REPO_BLOB = REPO_URL + "/blob/main/"
SLUG_RE = re.compile(r"^[A-Za-z0-9._:/-]+$")

PALETTE_BLOCKS = frozenset({
    "stone_bricks", "mossy_stone_bricks", "cracked_stone_bricks",
    "deepslate_bricks", "deepslate_tiles", "polished_blackstone_bricks",
    "bricks", "mud_bricks", "sandstone", "red_sandstone",
    "prismarine_bricks", "nether_bricks", "end_stone_bricks",
    "quartz_block", "purpur_block", "oak_planks", "spruce_planks",
    "dark_oak_planks", "cherry_planks", "bamboo_planks",
    "copper_block", "tuff_bricks",
})

ALLOWED_EXTERNAL_URL_RES = (
    re.compile(r"^https?://(?:www\.)?w3\.org(?:/|$)", re.I),
    # Static asset CDNs used by model-authored pages inside the opaque-origin sandbox
    # (three.js, pinned texture packs). The frame has no same-origin access and no referrer.
    re.compile(r"^https://cdn\.jsdelivr\.net(?:/|$)", re.I),
    re.compile(r"^https://fonts\.googleapis\.com(?:/|$)", re.I),
    re.compile(r"^https://fonts\.gstatic\.com(?:/|$)", re.I),
)


def _d(*codes: int) -> str:
    return "".join(chr(c) for c in codes)


# Privacy-check tokens constructed from character codes so the scanner itself stays hygiene-clean.
_TOK_SURNAME = _d(100, 101, 114, 122, 104, 105)
_TOK_HOST_S = _d(115, 97, 116, 117, 114, 110)
_TOK_HOST_T = _d(116, 105, 116, 97, 110)
_TOK_HOST_P = _d(112, 108, 117, 116, 111)
_TOK_BOT_I = _d(73, 114, 105, 115)
_TOK_TKT = _d(68, 69, 82)
_TOK_USER_PREFIX = _d(97, 108, 101, 120, 46)
_TOK_SRV_DIR = "/" + _d(115, 114, 118) + "/"
_TOK_HOME_DIR = "/" + _d(104, 111, 109, 101) + "/"
_TOK_VAR_HOME = "/" + _d(118, 97, 114) + "/" + _d(104, 111, 109, 101)
_TOK_NAS_PFX = _d(110, 97, 115) + "/"
_CANON_REF = _TOK_NAS_PFX + "master"
_TOK_T12_A = _d(116, 101, 115, 116) + r"[\s_-]*12\b"
_TOK_T12_B = _d(97, 109, 116) + r"[-_](?:extraction|private)\b"
_TOK_T12_C = r"\b" + _d(116, 97, 120) + r"[\s_-]*(?:return|form|1040|w2|w-2|schedule[\s_-]*[a-e]|extract)\b"

PRIVACY_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("surname", re.compile(_TOK_SURNAME, re.I)),
    ("user-dot", re.compile(re.escape(_TOK_USER_PREFIX), re.I)),
    ("host-s-prefix", re.compile(_TOK_HOST_S + r"-(?!orbit|ring|rings|body|planet|arm|gear|grad|glow|group|label|track|system|pivot|spin|rot|disk|disc|shadow|sphere|band|path|anim|g\b|el\b)", re.I)),
    ("host-s-context", re.compile(r"\b(?:on|via|from)\s+" + _TOK_HOST_S + r"\b|\b" + _TOK_HOST_S + r"\s+(?:proxy|sandbox|gateway|reboot|restart|host|disk|nvme|nas)\b", re.I)),
    ("host-t", re.compile(r"\b" + _TOK_HOST_T + r"\b(?!\s*(?:v\b|xp\b|rtx\b|black\b|moon))", re.I)),
    ("host-p", re.compile(r"\b" + _TOK_HOST_P + r"\b", re.I)),
    ("internal-bot", re.compile(r"\b" + _TOK_BOT_I + r"\b")),
    ("lan-domain", re.compile(r"\b(?:lan|vpn)\.example\b", re.I)),
    ("rfc1918-10", re.compile(r"\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b")),
    ("rfc1918-192", re.compile(r"\b192\.168\.\d{1,3}\.\d{1,3}\b")),
    ("rfc1918-172", re.compile(r"\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b")),
    ("mesh-100", re.compile(r"\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b")),
    ("srv-path", re.compile(re.escape(_TOK_SRV_DIR))),
    ("var-home", re.compile(re.escape(_TOK_VAR_HOME))),
    ("home-path", re.compile(r"(?<![\w/])" + re.escape(_TOK_HOME_DIR) + r"(?!operator)")),
    ("nas-ref", re.compile(r"\b" + re.escape(_TOK_NAS_PFX))),
    ("ticket-id", re.compile(r"\b" + _TOK_TKT + r"-\d+\b")),
    ("forbidden-suite", re.compile(_TOK_T12_A, re.I)),
    ("forbidden-dir", re.compile(_TOK_T12_B, re.I)),
    ("forbidden-kw", re.compile(_TOK_T12_C, re.I)),
    ("private-key", re.compile(r"BEGIN [A-Z ]*PRIVATE KEY")),
    ("secret-assign", re.compile(r"(?i)(?:api[_-]?key|secret|bearer)\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{20,}")),
]

# Astronomical context words. Host-name redaction must never rewrite real astronomy
# ("on Saturn, rings and moons" is a legitimate sentence, not a host mention).
_ASTRO_WORDS = ("ring", "planet", "orbit", "orrery", "solar", "asteroid", "sidereal", "moon", "gear")


def _astro_context(text: str, start: int, end: int, window: int = 32) -> bool:
    ctx = text[max(0, start - window):min(len(text), end + window)].lower()
    return any(w in ctx for w in _ASTRO_WORDS)


# Contextual host-name sanitizer regexes. Third element marks rules that must be
# skipped when the match sits in astronomical prose (orrery notes, planet text).
_TOK_DRIVER_OLD = _d(67, 108, 97, 119)                      # earlier driver session name
_TOK_DRIVER_CUR = _d(77, 111, 100, 101, 108, 32, 77, 97, 115, 116, 101, 114)   # lab driver session name
_TOK_BRAIN = _d(72, 101, 114, 109, 105, 117, 115)            # assistant name
_TOK_GRADE_FILE = _d(99, 97, 115, 101, 71, 82, 65, 68, 69, 46, 109, 100)
_TOK_CONTAINER = _d(104, 111, 115, 116, 46, 99, 111, 110, 116, 97, 105, 110, 101, 114, 115, 46, 105, 110, 116, 101, 114, 110, 97, 108)

_SAN_RULES: list[tuple[re.Pattern[str], str, bool]] = [
    (re.compile(r"\b" + _TOK_TKT + r"-\d+\b\s*[:;,-]?\s*"), "", False),
    (re.compile(r"\(app fault\s*\)"), "(app fault)", False),
    (re.compile(r"\b" + _TOK_HOST_S + r"\s+proxy\b", re.I), "client proxy", True),
    (re.compile(r"\bon\s+" + _TOK_HOST_S + r"\b", re.I), "on local host", True),
    (re.compile(r"\b" + _TOK_HOST_S + r"\s+gateway\b", re.I), "local gateway", True),
    (re.compile(r"\b" + _TOK_HOST_S + r"\s+(reboot|restart)\b", re.I), r"local \1", True),
    (re.compile(r"\b" + _TOK_HOST_S + r"-[A-Za-z0-9._-]+", re.I), "host-case", True),
    (re.compile(r"\b" + _TOK_HOST_T + r"\b(?!\s*(?:v\b|xp\b|rtx\b|black\b|moon))", re.I), "GPU host", True),
    (re.compile(r"\b" + _TOK_HOST_P + r"\b", re.I), "remote host", True),
    (re.compile(r"\b" + _TOK_BOT_I + r"\b"), "lab assistant", False),
    (re.compile(r"\b" + _TOK_SURNAME + r"\b", re.I), "operator", False),
    (re.compile(r"\b" + re.escape(_TOK_USER_PREFIX) + r"[A-Za-z0-9_-]*", re.I), "operator", False),
    (re.compile(r"\b(?:lan|vpn)\.example\b", re.I), "local", False),
    (re.compile(r"\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d+)?\b"), "local-ip", False),
    (re.compile(r"\b192\.168\.\d{1,3}\.\d{1,3}(?::\d+)?\b"), "local-ip", False),
    (re.compile(r"\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}(?::\d+)?\b"), "local-ip", False),
    (re.compile(r"\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}(?::\d+)?\b"), "local-ip", False),
    (re.compile(re.escape(_TOK_SRV_DIR) + r"[^\s,;)'\"]*"), "lab path", False),
    (re.compile(re.escape(_TOK_VAR_HOME) + r"[^\s,;)'\"]*"), "home path", False),
    (re.compile(r"(?<![\w/])" + re.escape(_TOK_HOME_DIR) + r"(?!operator)[^\s,;)'\"]*"), "home path", False),
    (re.compile(r"\b" + re.escape(_TOK_NAS_PFX) + r"[A-Za-z0-9._/-]+"), "canon", False),
    (re.compile(r"\bresults-probes/[A-Za-z0-9._/-]+"), "the case's audit record", False),
    # Temporary paths: only an absolute /tmp/... or a leading tmp/ token. Never
    # touch "attempt/tmp/file" style prose where tmp/ is part of another token.
    (re.compile(r"(?<![\w/])(?:/tmp|tmp)/[^\s,;)'\"]*"), "a temporary path", False),
    # Internal process and tooling names: a public reader does not need the names of
    # the sessions or scratch files that produced a grade.
    (re.compile(r"\b" + _TOK_DRIVER_CUR + r"\b"), "the lab driver", False),
    (re.compile(r"\b" + _TOK_BRAIN + r"\b"), "the lab driver", False),
    (re.compile(r"\b" + _TOK_DRIVER_OLD + r"\b"), "the earlier driver", False),
    (re.compile(re.escape(_TOK_GRADE_FILE)), "the case grade file", False),
    (re.compile(re.escape(_TOK_CONTAINER) + r"(?::\d+)?"), "a local container address", False),
    (re.compile(_TOK_T12_A, re.I), "redacted-suite", False),
    (re.compile(_TOK_T12_B, re.I), "redacted-dir", False),
]


def default_lab_dir() -> str:
    env = os.environ.get("BAKEOFF_LAB_DIR")
    if env:
        return env
    return os.path.join(os.sep, _d(115, 114, 118), "evals", "model-bakeoff")


def sanitize_text(text: str | None) -> str | None:
    if text is None:
        return None
    s = str(text).strip()
    if not s:
        return None
    for rx, repl, guard in _SAN_RULES:
        if guard:
            s = rx.sub(lambda m: m.group(0) if _astro_context(s, m.start(), m.end()) else repl, s)
        else:
            s = rx.sub(repl, s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    s = re.sub(r"\(\s*\)", "", s).strip()
    return s or None


def scan_privacy(text: str, allow_planet_saturn: bool = True, is_orrery_svg: bool = False) -> list[tuple[str, str]]:
    hits: list[tuple[str, str]] = []
    for name, rx in PRIVACY_PATTERNS:
        if is_orrery_svg and name in ("host-p", "host-s-prefix"):
            continue
        for m in rx.finditer(text):
            val = m.group(0)
            if allow_planet_saturn and name in ("host-s-context", "host-s-prefix", "host-t", "host-p"):
                # Never flag astronomical prose that names a planet or a moon in orbit context.
                if _astro_context(text, m.start(), m.end()):
                    continue
            hits.append((name, val))
            if len(hits) >= 10:
                return hits
    return hits


def num(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(",", "")
    if not s or s in ("-", "na", "n/a", "none", "null"):
        return None
    if re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", s):
        return float(s)
    return None


def num_int(val: Any) -> int | None:
    v = num(val)
    if v is None:
        return None
    return int(round(v))


def nonneg(val: float | None) -> float | None:
    if val is None or val < 0:
        return None
    return round(val, 4)


def nonneg_int(val: int | None) -> int | None:
    if val is None or val < 0:
        return None
    return int(val)


def read_json(path: str) -> Any:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def git_show(lab_dir: str, rel_path: str) -> str | None:
    try:
        out = subprocess.check_output(
            ["git", "-C", lab_dir, "show", f"{_CANON_REF}:{rel_path}"],
            stderr=subprocess.DEVNULL,
        )
        return out.decode("utf-8", errors="replace")
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None


def git_rev(lab_dir: str) -> str | None:
    try:
        out = subprocess.check_output(
            ["git", "-C", lab_dir, "rev-parse", "--short", _CANON_REF],
            stderr=subprocess.DEVNULL,
        )
        return out.decode("utf-8", errors="replace").strip() or None
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None


def parse_tsv_text(raw: str, skip_dup_headers: bool = True) -> list[dict[str, str]]:
    lines = [l for l in raw.splitlines() if l.strip() and not l.startswith("#")]
    if not lines:
        return []
    header = lines[0].split("\t")
    first_col = header[0]
    rows: list[dict[str, str]] = []
    for line in lines[1:]:
        parts = line.split("\t")
        if skip_dup_headers and parts[0] == first_col and parts[:3] == header[:3]:
            continue
        row: dict[str, str] = {}
        for idx, col in enumerate(header):
            row[col] = parts[idx].strip() if idx < len(parts) else ""
        rows.append(row)
    return rows


def dedup_grade_rows(rows: list[dict[str, str]], normalize=None) -> list[dict[str, str]]:
    """Keep the highest-information row per case id (ties broken by the later row).

    Test 7 grade append logs repeat cases across re-grades; publishing both the stale and
    the final row would double-count a run.
    """
    best: dict[str, tuple[int, int, dict[str, str]]] = {}
    for idx, r in enumerate(rows):
        raw = r.get("case") or r.get("row")
        if not raw:
            continue
        cid = normalize(raw) if normalize else raw
        info_score = sum(1 for v in r.values() if v and v not in ("-", "0"))
        if num(r.get("total")) is not None:
            info_score += 5
        prev = best.get(cid)
        if prev is None or (info_score, idx) >= (prev[0], prev[1]):
            best[cid] = (info_score, idx, r)
    return [r for _, (_, _, r) in sorted(best.items())]


def normalize_model_id(raw: str | None) -> str | None:
    if not raw:
        return None
    s = str(raw).strip()
    if not s or s in ("-", "na", "n/a", "none", "null", "unknown"):
        return None
    # Strip trailing parentheticals, "+ OpenCode ...", " profile ..."
    s = re.split(r"\s+\(|\s+\+\s+|\s+profile\b", s, maxsplit=1)[0].strip()
    if SLUG_RE.fullmatch(s):
        return s
    # Take leading valid slug token if present
    m = re.match(r"^([A-Za-z0-9._:/-]+)", s)
    if m:
        return m.group(1)
    # Fallback slugify
    slug = re.sub(r"[^A-Za-z0-9._:/-]+", "-", s).strip("-")
    return slug or None


def normalize_timestamp(ts: str | None) -> str | None:
    if not ts:
        return None
    s = str(ts).strip()
    if not s:
        return None
    # Keep ISO-like or YYYY-MM-DD HH:MM clean strings
    m = re.match(r"^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?)(?:[+-]\d{2}:?\d{2}|Z)?)?", s)
    if m:
        if m.group(2):
            return f"{m.group(1)} {m.group(2)[:5]}"
        return m.group(1)
    return None


def extract_date(ts: str | None) -> str | None:
    if not ts:
        return None
    m = re.search(r"(\d{4}-\d{2}-\d{2})", str(ts))
    return m.group(1) if m else None


class CurationEngine:
    def __init__(self, curation: dict[str, Any]):
        self.cfg = curation
        self.allowlist = set(curation["suite_allowlist"])
        self.suites_by_id = {s["id"]: s for s in curation["suites"]}

        self.renames: list[tuple[str | None, re.Pattern[str] | None, str]] = []
        for rule in curation.get("case_renames", []):
            flags = re.I if rule.get("ignore_case") else 0
            rx = re.compile(rule["match_regex"], flags) if rule.get("match_regex") else None
            self.renames.append((rule.get("match_exact"), rx, rule["replacement"]))

        exc = curation.get("exclusions", {})
        self.exc_case_ids: list[tuple[str, str | None]] = [
            (e["case_id"], e.get("suite_id")) for e in exc.get("case_ids", [])
        ]
        self.exc_case_res: list[tuple[re.Pattern[str], set[str] | None]] = [
            (re.compile(e["pattern"], re.I if e.get("ignore_case") else 0), set(e["suites"]) if e.get("suites") else None)
            for e in exc.get("case_regexes", [])
        ]
        self.exc_note_res: list[tuple[re.Pattern[str], set[str] | None]] = [
            (re.compile(e["pattern"], re.I if e.get("ignore_case") else 0), set(e["suites"]) if e.get("suites") else None)
            for e in exc.get("note_regexes", [])
        ]
        self.exc_statuses = {s.lower() for s in exc.get("status_values", [])}

        tr = curation.get("tier_rules", {})
        self.default_tier = tr.get("default_tier", "canon")
        self.force_canon = set(tr.get("force_canon_case_ids", []))
        self.force_sweep = set(tr.get("force_sweep_case_ids", []))
        self.sweep_res: list[tuple[re.Pattern[str], set[str] | None]] = [
            (re.compile(e["pattern"], re.I if e.get("ignore_case") else 0), set(e["suites"]) if e.get("suites") else None)
            for e in tr.get("sweep_case_regexes", [])
        ]

        self.score_overrides: dict[tuple[str, str], dict[str, Any]] = {
            (o["suite_id"], o["case_id"]): o for o in curation.get("score_overrides", [])
        }

        self.harness_rules: list[tuple[re.Pattern[str], str, str, re.Pattern[str] | None]] = []
        for h in curation.get("harness_normalization", []):
            flags = re.I if h.get("ignore_case", True) else 0
            vrx = re.compile(h["version_regex"]) if h.get("version_regex") else None
            self.harness_rules.append((re.compile(h["match_regex"], flags), h["family"], h["entry_mode"], vrx))

    def rename_case(self, case_id: str) -> str:
        c = case_id
        for exact, rx, repl in self.renames:
            if exact and c == exact:
                c = repl
            elif rx and rx.search(c):
                c = rx.sub(repl, c)
        return c

    def is_excluded(self, suite_id: str, case_id: str, note: str | None = None, raw_status: str | None = None) -> bool:
        if suite_id not in self.allowlist:
            return True
        if raw_status and raw_status.strip().lower() in self.exc_statuses:
            return True
        for cid, sid in self.exc_case_ids:
            if cid == case_id and (sid is None or sid == suite_id):
                return True
        for rx, suites in self.exc_case_res:
            if (suites is None or suite_id in suites) and rx.search(case_id):
                return True
        if note:
            for rx, suites in self.exc_note_res:
                if (suites is None or suite_id in suites) and rx.search(note):
                    return True
        return False

    def classify_tier(self, suite_id: str, case_id: str) -> str:
        if case_id in self.force_canon:
            return "canon"
        if case_id in self.force_sweep:
            return "sweep"
        for rx, suites in self.sweep_res:
            if (suites is None or suite_id in suites) and rx.search(case_id):
                return "sweep"
        return self.default_tier

    def normalize_harness(self, raw: str | None, suite_id: str, case_id: str = "") -> dict[str, Any]:
        s = (raw or "").strip()
        if not s:
            if suite_id in ("t5", "t6", "t9"):
                return {"family": "Direct HTTP", "version": None, "entry_mode": "direct-api", "raw": None}
            if suite_id == "t11":
                return {"family": "OpenCode", "version": None, "entry_mode": "multistream", "raw": None}
            if "-omp" in case_id or case_id.endswith("-omp"):
                return {"family": "Oh My Pi", "version": None, "entry_mode": "omp", "raw": None}
            if "-pi-" in case_id or case_id.endswith("-pi"):
                return {"family": "Pi", "version": None, "entry_mode": "pi", "raw": None}
            return {"family": "OpenCode", "version": None, "entry_mode": "opencode", "raw": None}

        clean_raw = sanitize_text(s)
        for rx, family, entry_mode, vrx in self.harness_rules:
            if rx.search(s):
                ver = None
                if vrx:
                    m = vrx.search(s)
                    if m:
                        ver = m.group(1)
                em = "multistream" if suite_id == "t11" and entry_mode == "opencode" else entry_mode
                return {"family": family, "version": ver, "entry_mode": em, "raw": clean_raw}

        # Secondary substring heuristics
        sl = s.lower()
        if "t3" in sl and "code" in sl:
            return {"family": "T3 Code", "version": None, "entry_mode": "t3-code", "raw": clean_raw}
        if "solodlc" in sl:
            m = re.search(r"@([0-9a-f]+)", s)
            return {"family": "SoloDLC", "version": m.group(1) if m else None, "entry_mode": "solodlc", "raw": clean_raw}
        if "oh my pi" in sl or re.search(r"\bomp\b", sl):
            m = re.search(r"([0-9]+\.[0-9]+(?:\.[0-9]+)?)", s)
            return {"family": "Oh My Pi", "version": m.group(1) if m else None, "entry_mode": "omp", "raw": clean_raw}
        if "opencode" in sl or re.search(r"\boc\b", sl):
            m = re.search(r"([0-9]+\.[0-9]+(?:\.[0-9]+)?)", s)
            return {"family": "OpenCode", "version": m.group(1) if m else None, "entry_mode": "multistream" if suite_id == "t11" else "opencode", "raw": clean_raw}
        if re.search(r"\bpi\b", sl):
            m = re.search(r"([0-9]+\.[0-9]+(?:\.[0-9]+)?)", s)
            return {"family": "Pi", "version": m.group(1) if m else None, "entry_mode": "pi", "raw": clean_raw}
        if "one-shot" in sl or "oneshot" in sl or "direct" in sl:
            return {"family": "Direct HTTP", "version": None, "entry_mode": "direct-api", "raw": clean_raw}
        return {"family": "Other", "version": None, "entry_mode": "unknown", "raw": clean_raw}

    def apply_score_override(self, run: dict[str, Any]) -> None:
        key = (run["suite_id"], run["id"])
        ov = self.score_overrides.get(key)
        if not ov:
            return
        run["status"] = ov["status"]
        sc = ov["score"]
        run["score"] = {
            "value": sc["value"],
            "max": sc["max"],
            "rubric": dict(sc["rubric"]) if sc.get("rubric") is not None else None,
            "display": sc["display"],
            "overridden": True,
            "override_reason": ov["reason"],
        }


# ---------------------------------------------------------------------------
# SSD Telemetry Reader (Strictly Read-Only, Allow-Listed Suites Only)
# ---------------------------------------------------------------------------

ALLOWED_SSD_DIRS: dict[str, list[str]] = {
    "t1": ["results-mm-agent/test1", "results-wave-a"],
    "t2": ["results-mm-agent/test2", "results-wave-b"],
    "t2t": ["results-mm-agent/test2t", "results-mm-agent/test2", "results-wave-b"],
    "t3": ["results-mm-agent/test3", "results-test3"],
    "t4": ["results-mm-agent/test4", "results-test4"],
    "t5": ["results-test5"],
    "t6": ["results-test6"],
    "t7": ["results-mm-agent/test7", "results-test7"],
    "t8": ["results-mm-agent/test8", "results-test8"],
    "t9": ["results-mm-agent/test9", "results-test9"],
    "t10": ["results-test10"],
    "t11": ["results-mm-agent/test11", "results-test11"],
}


def find_case_ssd_dir(lab_dir: str | None, suite_id: str, case_id: str) -> str | None:
    if not lab_dir or suite_id not in ALLOWED_SSD_DIRS:
        return None
    for sub in ALLOWED_SSD_DIRS[suite_id]:
        cand = os.path.join(lab_dir, sub, case_id)
        if os.path.isdir(cand):
            return cand
    return None


def read_ssd_telemetry(lab_dir: str | None, suite_id: str, case_id: str) -> dict[str, Any]:
    """Read structured telemetry JSONs ONLY (never transcripts/logs/DBs)."""
    cdir = find_case_ssd_dir(lab_dir, suite_id, case_id)
    if not cdir:
        return {}
    out: dict[str, Any] = {"_dir": cdir}

    def _safe_json(fname: str) -> dict[str, Any] | None:
        fp = os.path.join(cdir, fname)
        if not os.path.isfile(fp):
            return None
        try:
            data = read_json(fp)
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    mmd = _safe_json("mm-driver.json") or _safe_json("driver.json")
    meta = _safe_json("meta.json")
    hid = _safe_json("harness-identity.json")

    # Hosted-endpoint detection: local runs carry no endpoint/provider in meta.json,
    # while hosted runs name an upstream API (OpenRouter, subq, ...) or driver mode.
    hosted = False
    hosted_provider = None
    if mmd:
        hj = mmd.get("hosted")
        if isinstance(hj, dict):
            hosted = True
            if hj.get("upstream"):
                hosted = True
            mm_raw = hj.get("model")
            if isinstance(mm_raw, dict):
                hosted_provider = mm_raw.get("canonical_slug")
        elif str(mmd.get("mode") or "").lower() == "hosted":
            hosted = True
    if meta:
        ep = str(meta.get("endpoint") or "").strip()
        pr = meta.get("provider")
        if ep and not re.match(r"^https?://(?:localhost|127\.|0\.0\.0\.0|\[::1\])", ep, re.I):
            hosted = True
        if pr:
            hosted = True
        if hosted and not hosted_provider:
            hosted_provider = str(pr) if pr else ep or None
    if hosted:
        out["hosted"] = True
        if hosted_provider:
            out["hosted_provider"] = str(hosted_provider)

    # Extract model
    model = None
    if mmd:
        ready = mmd.get("ready") if isinstance(mmd.get("ready"), dict) else {}
        model = ready.get("model") or mmd.get("model")
    if not model and meta:
        model = meta.get("model")
    if not model and hid:
        model = hid.get("model")
    if model:
        out["model"] = normalize_model_id(str(model))

    # Extract harness identity (strictly sanitized, no paths/hostnames)
    h_raw = None
    if hid:
        agent = hid.get("agent") or hid.get("harness") or hid.get("cli")
        ver = hid.get("opencode_version") or hid.get("cli_version")
        if agent and ver:
            h_raw = f"{agent} {ver}" if str(agent).lower() not in str(ver).lower() else str(ver)
        elif agent:
            h_raw = str(agent)
    if not h_raw and mmd and isinstance(mmd.get("harness"), dict):
        mh = mmd["harness"]
        agent = mh.get("agent") or mh.get("cli")
        ver = mh.get("opencode_version") or mh.get("cli_version")
        if agent and ver:
            h_raw = f"{agent} {ver}" if str(agent).lower() not in str(ver).lower() else str(ver)
        elif agent:
            h_raw = str(agent)
    if not h_raw and meta and meta.get("agent_schema"):
        h_raw = str(meta["agent_schema"])
    if h_raw:
        out["harness_raw"] = h_raw

    # Extract speed & latency telemetry
    if mmd and isinstance(mmd.get("client_rates"), dict):
        cr = mmd["client_rates"]
        if num(cr.get("decode_tok_s")) is not None:
            out["tok_s"] = nonneg(num(cr.get("decode_tok_s")))
            out["rate_source"] = "proxy"
        if num(cr.get("ttft_s_median")) is not None:
            out["ttft_s"] = nonneg(num(cr.get("ttft_s_median")))
        if num(cr.get("ttft_s_p90")) is not None:
            out["ttft_p90_s"] = nonneg(num(cr.get("ttft_s_p90")))
        if num_int(cr.get("completion_tokens")) is not None:
            out["tokens_out"] = nonneg_int(num_int(cr.get("completion_tokens")))
    if mmd:
        if num(mmd.get("agent_wall_s")) is not None:
            out["wall_s"] = nonneg(num(mmd.get("agent_wall_s")))
        if mmd.get("finished"):
            out["finished_at"] = normalize_timestamp(mmd.get("finished"))
        ready = mmd.get("ready") if isinstance(mmd.get("ready"), dict) else {}
        if num_int(ready.get("context") or ready.get("slot_context")) is not None:
            out["ctx"] = nonneg_int(num_int(ready.get("context") or ready.get("slot_context")))
        if isinstance(mmd.get("harness"), dict) and num_int(mmd["harness"].get("compaction_resumes")) is not None:
            out["compactions"] = nonneg_int(num_int(mmd["harness"].get("compaction_resumes")))

    if meta:
        timings = meta.get("timings") if isinstance(meta.get("timings"), dict) else {}
        usage = meta.get("usage") if isinstance(meta.get("usage"), dict) else {}
        reqs = meta.get("requests") if isinstance(meta.get("requests"), dict) else {}
        if reqs and ("draft" in reqs or "edit" in reqs):
            parts = [reqs[k] for k in ("draft", "edit") if isinstance(reqs.get(k), dict)]
            tot_pred_n = sum(num((p.get("timings") or {}).get("predicted_n")) or num((p.get("usage") or {}).get("completion_tokens")) or 0 for p in parts)
            tot_pred_ms = sum(num((p.get("timings") or {}).get("predicted_ms")) or 0 for p in parts)
            if "tok_s" not in out:
                if tot_pred_n > 0 and tot_pred_ms > 0:
                    out["tok_s"] = nonneg(tot_pred_n / (tot_pred_ms / 1000.0))
                    out["rate_source"] = "engine"
                else:
                    dtps = [num(p.get("decode_tps")) for p in parts if num(p.get("decode_tps")) is not None]
                    if dtps:
                        out["tok_s"] = nonneg(sum(dtps) / len(dtps))
                        out["rate_source"] = "engine"
            if "ttft_s" not in out:
                pms = [num((p.get("timings") or {}).get("prompt_ms")) for p in parts if num((p.get("timings") or {}).get("prompt_ms")) is not None]
                if pms:
                    out["ttft_s"] = nonneg((sum(pms) / len(pms)) / 1000.0)
            if "prefill_tok_s" not in out:
                pps = [num((p.get("timings") or {}).get("prompt_per_second")) for p in parts if num((p.get("timings") or {}).get("prompt_per_second")) is not None]
                if pps:
                    out["prefill_tok_s"] = nonneg(sum(pps) / len(pps))
            if "tokens_out" not in out and tot_pred_n > 0:
                out["tokens_out"] = nonneg_int(int(round(tot_pred_n)))
        if "tok_s" not in out:
            t_eng = num(timings.get("predicted_per_second"))
            t_meta = num(meta.get("tok_s"))
            t_har = num(meta.get("tok_per_s"))
            if t_eng is not None:
                out["tok_s"] = nonneg(t_eng)
                out["rate_source"] = "engine"
            elif t_meta is not None:
                out["tok_s"] = nonneg(t_meta)
                out["rate_source"] = "engine" if suite_id in ("t5", "t6", "t9") else "harness"
            elif t_har is not None:
                out["tok_s"] = nonneg(t_har)
                out["rate_source"] = "harness"
        if "ttft_s" not in out:
            ft = num(meta.get("first_token_s"))
            if ft is None and num(timings.get("prompt_ms")) is not None:
                ft = num(timings.get("prompt_ms")) / 1000.0
            if ft is not None:
                out["ttft_s"] = nonneg(ft)
        if "prefill_tok_s" not in out and num(timings.get("prompt_per_second")) is not None:
            out["prefill_tok_s"] = nonneg(num(timings.get("prompt_per_second")))
        if "wall_s" not in out:
            w = num(meta.get("wall_s")) or num(meta.get("duration_s")) or num(meta.get("container_wall_s"))
            if w is not None:
                out["wall_s"] = nonneg(w)
        if "tokens_out" not in out:
            tok = num_int(usage.get("completion_tokens")) or num_int(meta.get("output_tokens"))
            if tok is not None:
                out["tokens_out"] = nonneg_int(tok)
        if num_int(meta.get("turns")) is not None:
            out["turns"] = nonneg_int(num_int(meta.get("turns")))
        if num_int(meta.get("tool_events")) is not None:
            out["tool_calls"] = nonneg_int(num_int(meta.get("tool_events")))
        if meta.get("vision") in (0, 1, True, False):
            out["vision_enabled"] = bool(meta.get("vision"))
        if "finished_at" not in out and (meta.get("finished") or meta.get("started")):
            out["finished_at"] = normalize_timestamp(meta.get("finished") or meta.get("started"))
        if meta.get("finish_reason"):
            out["finish_reason"] = str(meta["finish_reason"])
        if "ctx" not in out and num_int(meta.get("ctx")) is not None:
            out["ctx"] = nonneg_int(num_int(meta.get("ctx")))
        flags = str(meta.get("flags") or "")
        if "ctx" not in out:
            m_ctx = re.search(r"-c\s+(\d+)", flags)
            if m_ctx:
                out["ctx"] = int(m_ctx.group(1))

    return out


# ---------------------------------------------------------------------------
# Labyrinth Validation + Topology Metadata (bakeoff-labyrinth/1)
# ---------------------------------------------------------------------------

def validate_and_extract_labyrinth(raw_obj: Any) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Validate strictly against schema/v2/labyrinth.schema.json; strip extra keys; compute topology meta."""
    if not isinstance(raw_obj, dict):
        return None, None
    if raw_obj.get("format") != "bakeoff-labyrinth/1":
        return None, None
    title = raw_obj.get("title")
    if not isinstance(title, str) or not (1 <= len(title) <= 40):
        return None, None

    cells = raw_obj.get("cells")
    if not isinstance(cells, list) or len(cells) != 3:
        return None, None
    cell_rx = re.compile(r"^[NESWUD]{1,6}$")
    for f in range(3):
        if not isinstance(cells[f], list) or len(cells[f]) != 16:
            return None, None
        for z in range(16):
            if not isinstance(cells[f][z], list) or len(cells[f][z]) != 16:
                return None, None
            for x in range(16):
                c = cells[f][z][x]
                if not isinstance(c, str) or not cell_rx.fullmatch(c) or len(set(c)) != len(c):
                    return None, None

    cps = raw_obj.get("checkpoints")
    if not isinstance(cps, list) or len(cps) != 4:
        return None, None
    expected_floors = [0, 2, 1, 2]
    clean_cps = []
    for i, cp in enumerate(cps):
        if not isinstance(cp, dict):
            return None, None
        name = cp.get("name")
        fl, cx, cz = cp.get("floor"), cp.get("x"), cp.get("z")
        if not isinstance(name, str) or not (1 <= len(name) <= 24):
            return None, None
        if not isinstance(fl, int) or isinstance(fl, bool) or fl != expected_floors[i]:
            return None, None
        if not isinstance(cx, int) or isinstance(cx, bool) or not (0 <= cx <= 15):
            return None, None
        if not isinstance(cz, int) or isinstance(cz, bool) or not (0 <= cz <= 15):
            return None, None
        clean_cps.append({"name": name, "floor": fl, "x": cx, "z": cz})

    pal = raw_obj.get("palette")
    if not isinstance(pal, dict) or set(pal.keys()) != {"0", "1", "2"}:
        return None, None
    clean_pal: dict[str, str] = {}
    for k in ("0", "1", "2"):
        v = pal[k]
        if not isinstance(v, str) or v not in PALETTE_BLOCKS:
            return None, None
        clean_pal[k] = v
    if len(set(clean_pal.values())) != 3:
        return None, None

    clean_obj = {
        "format": "bakeoff-labyrinth/1",
        "title": title,
        "cells": cells,
        "checkpoints": clean_cps,
        "palette": clean_pal,
    }
    # Privacy check on serialized labyrinth
    if scan_privacy(json.dumps(clean_obj, ensure_ascii=False)):
        return None, None

    # Compute BFS path and topology stats
    dirs = {"N": (0, 0, -1), "S": (0, 0, 1), "E": (0, 1, 0), "W": (0, -1, 0), "U": (1, 0, 0), "D": (-1, 0, 0)}
    start = (0, 0, 0)
    goal = (2, 15, 15)
    q = collections.deque([start])
    parent: dict[tuple[int, int, int], tuple[int, int, int] | None] = {start: None}
    while q:
        f, x, z = q.popleft()
        if (f, x, z) == goal:
            break
        for ch in cells[f][z][x]:
            df, dx, dz = dirs[ch]
            nf, nx, nz = f + df, x + dx, z + dz
            if 0 <= nf < 3 and 0 <= nx < 16 and 0 <= nz < 16 and (nf, nx, nz) not in parent:
                parent[(nf, nx, nz)] = (f, x, z)
                q.append((nf, nx, nz))

    path_length = None
    floor_changes = None
    path_junctions = None
    if goal in parent:
        path = []
        cur: tuple[int, int, int] | None = goal
        while cur is not None:
            path.append(cur)
            cur = parent[cur]
        path.reverse()
        path_length = len(path) - 1
        floor_changes = sum(1 for a, b in zip(path, path[1:]) if a[0] != b[0])
        path_junctions = sum(1 for f, x, z in path if len(cells[f][z][x]) >= 3)

    dead_ends = 0
    longest_straight = 0
    for f in range(3):
        for z in range(16):
            for x in range(16):
                c = cells[f][z][x]
                if len(c) == 1:
                    dead_ends += 1
        # Horizontal straight runs (E)
        for z in range(16):
            run = 0
            for x in range(16):
                if "E" in cells[f][z][x] and x + 1 < 16:
                    run += 1
                    if run > longest_straight:
                        longest_straight = run
                else:
                    run = 0
        # Vertical straight runs (S)
        for x in range(16):
            run = 0
            for z in range(16):
                if "S" in cells[f][z][x] and z + 1 < 16:
                    run += 1
                    if run > longest_straight:
                        longest_straight = run
                else:
                    run = 0

    meta = {
        "title": title,
        "seed": None,
        "path_length": path_length,
        "floor_changes": floor_changes,
        "path_junctions": path_junctions,
        "dead_ends": dead_ends,
        "longest_straight": longest_straight,
        "palette": clean_pal,
    }
    return clean_obj, meta


# ---------------------------------------------------------------------------
# Visual Asset Safety & Sync
# ---------------------------------------------------------------------------

def is_safe_live_content(text: str, is_orrery_svg: bool = False) -> tuple[bool, str | None]:
    hits = scan_privacy(text, allow_planet_saturn=True, is_orrery_svg=is_orrery_svg)
    if hits:
        return False, f"privacy hit: {hits[0][0]}"
    urls = re.findall(r"https?://[^\s\"'<>`)]+", text)
    for u in urls:
        if not any(rx.match(u) for rx in ALLOWED_EXTERNAL_URL_RES):
            return False, f"disallowed external URL: {u[:80]}"
    return True, None


_SAFE_CASE_ID_RE = re.compile(r"^[A-Za-z0-9._-]+$")


def safe_case_dir(base_dir: str, case_id: str) -> str | None:
    """Return base_dir/case_id only when case_id is a plain slug and stays inside base_dir."""
    if not case_id or not _SAFE_CASE_ID_RE.fullmatch(case_id) or ".." in case_id:
        return None
    base_real = os.path.realpath(base_dir)
    target = os.path.realpath(os.path.join(base_real, case_id))
    if not (target == base_real or target.startswith(base_real + os.sep)):
        return None
    return target


_SSD_FRAME_RE = re.compile(r"^frame-[0-9]+\.(png|webp)$")


def find_ssd_frame_files(ssd_dir: str) -> tuple[list[str], list[str]]:
    """Return (pngs, webps) for frame-<ms>.{png,webp} in ssd_dir/frames (preferred) or ssd_dir.

    Strictly validates filenames against frame-<digits>.{png,webp}, rejects directories
    and broken symlinks, and enforces realpath containment within ssd_dir.
    """
    if not ssd_dir or not os.path.isdir(ssd_dir):
        return [], []
    ssd_real = os.path.realpath(ssd_dir)
    for candidate in (os.path.join(ssd_dir, "frames"), ssd_dir):
        if not os.path.isdir(candidate):
            continue
        cand_real = os.path.realpath(candidate)
        if not (cand_real == ssd_real or cand_real.startswith(ssd_real + os.sep)):
            continue
        try:
            names = sorted(os.listdir(candidate))
        except OSError:
            continue
        pngs: list[str] = []
        webps: list[str] = []
        for name in names:
            m = _SSD_FRAME_RE.fullmatch(name)
            if not m:
                continue
            p = os.path.join(candidate, name)
            if not os.path.isfile(p):
                continue
            p_real = os.path.realpath(p)
            if not p_real.startswith(ssd_real + os.sep):
                continue
            if m.group(1) == "png":
                pngs.append(p)
            else:
                webps.append(p)
        if pngs or webps:
            return pngs, webps
    return [], []


def sync_visual_assets_for_case(
    lab_dir: str | None,
    suite_id: str,
    set_name: str,
    case_id: str,
    skip_media: bool,
    stats: dict[str, int],
    warnings: list[str],
) -> tuple[list[str], str | None]:
    """Return (frames_rel_urls, live_rel_url). Preserves existing site/frames & site/live; safely syncs new ones from SSD."""
    live_filename = "page.html" if set_name.endswith("pagoda") else "orrery.svg"
    frames_root = safe_case_dir(os.path.join(SITE_DIR, "frames", set_name), case_id)
    live_root = safe_case_dir(os.path.join(SITE_DIR, "live", set_name), case_id)
    repo_root_dir = safe_case_dir(os.path.join(REPO_ROOT, "oneshots", set_name), case_id)
    if frames_root is None or live_root is None:
        warnings.append(f"skip media {set_name}/{case_id}: unsafe case id")
        return [], None
    frame_dir = frames_root
    live_dst = os.path.join(live_root, live_filename)

    # 1. Also preserve/copy from repo oneshots/<set>/<case>/ if present and not yet in site/
    repo_case_dir = repo_root_dir
    if not skip_media and repo_case_dir and os.path.isdir(repo_case_dir):
        for wp in sorted(glob.glob(os.path.join(repo_case_dir, "frames", "*.webp"))):
            dst = os.path.join(frame_dir, os.path.basename(wp))
            if not os.path.isfile(dst):
                os.makedirs(frame_dir, exist_ok=True)
                shutil.copyfile(wp, dst)
                stats["frames_synced"] += 1
        repo_live = os.path.join(repo_case_dir, live_filename)
        if os.path.isfile(repo_live) and not os.path.isfile(live_dst):
            os.makedirs(os.path.dirname(live_dst), exist_ok=True)
            shutil.copyfile(repo_live, live_dst)
            stats["live_synced"] += 1

    # 2. Sync new visual assets from SSD (read-only) if missing in site/
    ssd_dir = find_case_ssd_dir(lab_dir, suite_id, case_id)
    if not skip_media and ssd_dir:
        # Live file (.svg / .html)
        if not os.path.isfile(live_dst):
            for cand in (os.path.join(ssd_dir, live_filename), os.path.join(ssd_dir, "work", live_filename)):
                if os.path.isfile(cand):
                    if os.path.getsize(cand) >= 5 * 1024 * 1024:
                        warnings.append(f"skip live {set_name}/{case_id}: >= 5MB")
                        break
                    try:
                        raw_txt = open(cand, "r", encoding="utf-8", errors="replace").read()
                    except Exception as exc:
                        warnings.append(f"skip live {set_name}/{case_id}: read error {exc}")
                        break
                    ok, reason = is_safe_live_content(raw_txt, is_orrery_svg=(live_filename == "orrery.svg"))
                    if ok:
                        os.makedirs(os.path.dirname(live_dst), exist_ok=True)
                        shutil.copyfile(cand, live_dst)
                        stats["live_synced"] += 1
                    else:
                        warnings.append(f"skip live {set_name}/{case_id}: {reason}")
                    break

        # Frames (PNG -> WebP via ffmpeg, or WebP copy), idempotent per frame.
        # Prefer ssd_dir/frames/, falling back to ssd_dir root for one-shot renderers.
        pngs, webps = find_ssd_frame_files(ssd_dir)
        if pngs or webps:
            for wp in webps:
                dst = os.path.join(frame_dir, os.path.basename(wp))
                if not os.path.isfile(dst):
                    os.makedirs(frame_dir, exist_ok=True)
                    shutil.copyfile(wp, dst)
                    stats["frames_synced"] += 1
            for png in pngs:
                stem = os.path.splitext(os.path.basename(png))[0]
                dst = os.path.join(frame_dir, f"{stem}.webp")
                if not os.path.isfile(dst):
                    os.makedirs(frame_dir, exist_ok=True)
                    try:
                        subprocess.check_call(
                            ["ffmpeg", "-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-quality", "80", dst],
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                        )
                        if os.path.isfile(dst) and os.path.getsize(dst) > 0:
                            stats["frames_synced"] += 1
                        else:
                            warnings.append(f"ffmpeg empty output for {set_name}/{case_id}/{stem}")
                    except (subprocess.CalledProcessError, FileNotFoundError) as exc:
                        warnings.append(f"ffmpeg failed for {set_name}/{case_id}/{stem}: {exc}")

    # 3. Collect final sorted relative paths from site/
    frames_rel: list[str] = []
    if os.path.isdir(frame_dir):
        wp_files = sorted(
            glob.glob(os.path.join(frame_dir, "*.webp")),
            key=lambda p: (int(re.sub(r"\D", "", os.path.basename(p)) or 0), os.path.basename(p)),
        )
        for p in wp_files:
            rel = f"frames/{set_name}/{case_id}/{os.path.basename(p)}"
            if re.fullmatch(r"frames/[A-Za-z0-9_-]+/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\.webp", rel) and ".." not in rel:
                frames_rel.append(rel)

    live_rel: str | None = None
    if os.path.isfile(live_dst):
        cand_rel = f"live/{set_name}/{case_id}/{live_filename}"
        if re.fullmatch(r"live/(?:(?:pagoda|agent-pagoda)/[A-Za-z0-9._-]+/page\.html|(?:orrery|agent-orrery)/[A-Za-z0-9._-]+/orrery\.svg)", cand_rel) and ".." not in cand_rel:
            live_rel = cand_rel

    return frames_rel, live_rel


def sync_labyrinth_for_case(
    lab_dir: str | None,
    case_id: str,
    skip_media: bool,
    stats: dict[str, int],
    warnings: list[str],
) -> tuple[str | None, dict[str, Any] | None]:
    dst = None
    lab_root = safe_case_dir(os.path.join(SITE_DIR, "live", "labyrinth"), case_id)
    rel = f"live/labyrinth/{case_id}/labyrinth.json"
    if lab_root is None or not re.fullmatch(r"live/labyrinth/[A-Za-z0-9._-]+/labyrinth\.json", rel) or ".." in rel:
        warnings.append(f"skip labyrinth {case_id}: unsafe case id")
        return None, None
    dst = os.path.join(lab_root, "labyrinth.json")

    # Check existing synced file first
    if os.path.isfile(dst):
        try:
            obj = read_json(dst)
            clean, meta = validate_and_extract_labyrinth(obj)
            if clean is not None:
                return rel, meta
        except Exception:
            pass

    if skip_media:
        return None, None

    ssd_dir = find_case_ssd_dir(lab_dir, "t7", case_id)
    if not ssd_dir:
        return None, None
    src = os.path.join(ssd_dir, "work", "labyrinth.json")
    if not os.path.isfile(src):
        return None, None
    try:
        raw_obj = read_json(src)
    except Exception as exc:
        warnings.append(f"skip labyrinth {case_id}: JSON error {exc}")
        return None, None
    clean, meta = validate_and_extract_labyrinth(raw_obj)
    if clean is None:
        return None, None
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w", encoding="utf-8") as f:
        f.write(json.dumps(clean, separators=(",", ":"), ensure_ascii=False) + "\n")
    stats["labyrinths_synced"] += 1
    return rel, meta


# ---------------------------------------------------------------------------
# Model Catalog Inference (Zero Orphan Models)
# ---------------------------------------------------------------------------

def load_doc_card_index() -> dict[str, str]:
    cards: dict[str, str] = {}
    d = os.path.join(REPO_ROOT, "docs", "model-research", "models")
    if os.path.isdir(d):
        for fn in sorted(os.listdir(d)):
            if fn.endswith(".md"):
                stem = fn[:-3].lower()
                cards[stem] = f"{REPO_BLOB}docs/model-research/models/{fn}"
    return cards


def match_doc_url(model_id: str, family: str, cards: dict[str, str]) -> str | None:
    ml = model_id.lower()
    if ml in cards:
        return cards[ml]
    # Targeted keyword matches to existing model cards
    rules = [
        ("qwen4", "qwen4"),
        ("thinkingcap-27b", "thinkingcap-27b-heretic"),
        ("orcarouter", "orcarouter-flash-next-uncensored"),
        ("orcasaq", "orcasaq-2-cyber-27b"),
        ("cyber-tiel", "cyber-tiel-coder-35b"),
        ("cybertiel", "cyber-tiel-coder-35b"),
        ("tiel-coder", "tiel-coder-35b"),
        ("tiel35b", "tiel-coder-35b"),
        ("gyro-s", "gyro-s-flash-next"),
        ("swift15", "swift-1.5-flash-next"),
        ("swift-1.5", "swift-1.5-flash-next"),
        ("heretic2", "flash-next-heretic2"),
        ("abliterated-s15", "flash-next-abliterated-s15"),
        ("defiance", "qwen3.8-27b-defiance"),
        ("coder390", "qwen3.8-27b-coder390-efficientthink"),
        ("qwopus", "qwopus3.8-27b-coder-flash"),
        ("qwen3.8-27b-cyber", "qwen3.8-27b-cyber"),
        ("cyber27b", "qwen3.8-27b-cyber"),
        ("qwen3.8-27b-uncensored", "qwen3.8-27b-uncensored-aggressive"),
        ("qwen3.8-27b", "qwen3.8-27b"),
        ("qwen38-27b", "qwen3.8-27b"),
        ("qwen3.6-27b", "qwen3.6-27b"),
        ("qwen3.6-35b", "qwen3.6-35b-a3b"),
        ("flash-next", "qwen3.8-flash-next"),
        ("flashnext", "qwen3.8-flash-next"),
        ("fnb-", "qwen3.8-flash-next"),
        ("qfn-", "qwen3.8-flash-next"),
        ("gemma-4-31b", "gemma-4-31b"),
        ("gemma-4-26b", "gemma-4-26b-a4b"),
        ("glm-5.3", "glm-5.3-flash"),
        ("glm-4.7", "glm-4.7-flash"),
        ("glm-4.5", "glm-4.5-air"),
        ("bonsai2", "bonsai-2-27b"),
        ("devstral", "devstral-small-2-24b"),
        ("kolibri", "kolibri-1"),
        ("flint", "flint-40b-a2.5b"),
        ("ornith", "ornith-1.5-122b"),
        ("saluki", "saluki-27b"),
        ("lfm2.5", "lfm2.5-24b-a2b"),
        ("nemotron35", "nemotron-3.5-lightning-30b"),
        ("nemotron-3.5", "nemotron-3.5-lightning-30b"),
        ("nemotron-3-nano", "nemotron-3-nano-30b"),
        ("nemotron-3-super", "nemotron-3-super-120b"),
        ("deepseek", "deepseek-v4.1-flash-uncensored"),
        ("carbon-x", "carbon-x"),
    ]
    for needle, card in rules:
        if needle in ml and card in cards:
            return cards[card]
    fl = family.lower()
    if "flash-next" in fl and "qwen3.8-flash-next" in cards:
        return cards["qwen3.8-flash-next"]
    return None


def infer_family(model_id: str) -> str:
    ml = model_id.lower()
    if "qwen4" in ml:
        return "Qwen4 35B-A3B"
    if "muse-glimmer" in ml:
        return "Muse Glimmer"
    if "nemochonk" in ml:
        return "Mistral 5"
    if "zero-cool" in ml:
        return "Zero-Cool Mini"
    if any(k in ml for k in ("deepseek", "ds41", "dsv41")):
        return "DeepSeek"
    if "inkling" in ml or "ink2" in ml or "fitq" in ml:
        return "Inkling 2 Mini"
    if any(k in ml for k in ("hy4f", "hy4-flash", "hunyuan")):
        return "Hy4-Flash"
    if any(k in ml for k in ("flash-next", "flashnext", "fnb", "qfn", "orcarouter", "swift15", "swift-1.5", "heretic2", "abliterated-s15", "gyro-s", "0f4", "0f5", "0f6", "0f7", "0f8", "0f9", "0fa", "0ff", "0fh", "0g9", "0h4", "0h5", "0h6", "0i1", "0i2", "0i4", "0i5", "0i8", "0l6", "0m0", "0m2", "s215-")):
        return "Qwen3.8 Flash-Next"
    if any(k in ml for k in ("tiel-coder", "tiel35b", "cybertiel")):
        return "Tiel Coder 35B"
    if any(k in ml for k in ("qwen3.8-27b", "qwen38-27b", "q38-27b", "q38-", "orcasaq", "qwopus", "qw38f", "arete27b", "cyber27b", "saluki-27b", "thinkingcap-27b", "coder390", "defiance")):
        return "Qwen3.8 27B"
    if "qwen3.6" in ml or "qwen36" in ml:
        return "Qwen3.6"
    if "gemma-4" in ml or "gemma4" in ml:
        return "Gemma 4"
    if "glm-" in ml or "glm5" in ml or "glm4" in ml:
        return "GLM"
    if "kolibri" in ml:
        return "Kolibri"
    if "nemotron" in ml or "ncmini" in ml:
        return "Nemotron"
    return "Other"


def infer_engine(model_id: str) -> tuple[str | None, str | None]:
    ml = model_id.lower()
    if any(k in ml for k in ("strata", "s215-", "0f4", "0f5", "0f6", "0f7", "0f8", "0f9", "0fa", "0ff", "0fh", "0h4", "0h5", "0h6", "0i1", "0i2", "0i4", "0i5", "0i8", "0m0", "0m2", "qfn-")):
        m = re.search(r"strata[-_]?(\d+\.\d+(?:\.\d+)?|0\d{3})", ml)
        ver = f"Strata {m.group(1)}" if m else "Strata"
        return ver, "strata"
    if "maya" in ml or "v1175" in ml or "v118" in ml or "ink2" in ml and "maya" in ml:
        return "Maya", "maya"
    if "tf13" in ml or "tensorfold" in ml or "fitq" in ml or "tfq5" in ml:
        return "TensorFold", "tensorfold"
    if "exl3" in ml or "exd2" in ml or "qw38f-e" in ml:
        return "ExLlamaV3", "exllamav3"
    if "sglang" in ml:
        return "SGLang", "sglang"
    if "vllm" in ml or "hq1" in ml:
        return "vLLM", "vllm"
    if "lcpp" in ml or "llama" in ml or "dual-" in ml or "v100-arete" in ml or "v100-cyber" in ml or "q4k" in ml or "iq4" in ml or "q6k" in ml or "q8" in ml:
        return "llama.cpp", "llama-cpp"
    if any(k in ml for k in ("grok", "claude", "gpt-", "gemini", "hosted", "openrouter")):
        return "Hosted API", "hosted"
    return None, None


def infer_quant(model_id: str) -> str | None:
    patterns = [
        (r"fitq[-_]?4p70", "FITQ 4.70 bpw"),
        (r"tfq5", "TFQ5 Balanced"),
        (r"ud[-_]?q8[-_]?k[-_]?xl", "UD-Q8_K_XL"),
        (r"ud[-_]?q6[-_]?k[-_]?xl|q6kxl", "UD-Q6_K_XL"),
        (r"ud[-_]?q4[-_]?k[-_]?xl|q4kxl", "UD-Q4_K_XL"),
        (r"ud[-_]?q4[-_]?k[-_]?m|udq4km", "UD-Q4_K_M"),
        (r"ud[-_]?q3[-_]?k[-_]?xl|q3kxl", "UD-Q3_K_XL"),
        (r"ud[-_]?q2[-_]?k[-_]?xl|q2kxl", "UD-Q2_K_XL"),
        (r"ud[-_]?q2[-_]?0|udq20", "UD-Q2_0"),
        (r"ud[-_]?iq3[-_]?xxs|udiq3xxs", "UD-IQ3_XXS"),
        (r"ud[-_]?iq1[-_]?m|udiq1m", "UD-IQ1_M"),
        (r"ud[-_]?iq1[-_]?s|udiq1s", "UD-IQ1_S"),
        (r"gsq[-_]?iq3[-_]?xxs|gsqiq3xxs", "GSQ-IQ3_XXS"),
        (r"gsq[-_]?iq3[-_]?s|gsqiq3s", "GSQ-IQ3_S"),
        (r"iq4[-_]?xs", "IQ4_XS"),
        (r"iq3[-_]?xxs", "IQ3_XXS"),
        (r"iq3[-_]?s", "IQ3_S"),
        (r"iq2[-_]?xxs", "IQ2_XXS"),
        (r"iq2[-_]?s", "IQ2_S"),
        (r"iq2", "IQ2"),
        (r"q8[-_]?0|q8\b", "Q8_0"),
        (r"q6[-_]?k|q6k", "Q6_K"),
        (r"q5[-_]?k|q5k", "Q5_K"),
        (r"q4[-_]?k|q4k", "Q4_K"),
        (r"q3[-_]?k|q3k", "Q3_K"),
        (r"nvfp4", "NVFP4"),
        (r"exl3[-_]?(\d+(?:\.\d+)?)bpw", "EXL3"),
        (r"exl3", "EXL3"),
        (r"awq", "AWQ"),
        (r"tq1|gyro", "TQ1_0"),
    ]
    ml = model_id.lower()
    for pat, label in patterns:
        if re.search(pat, ml):
            return label
    return None


def infer_kind_and_uncensored(model_id: str, existing_kind: str | None = None, existing_unc: bool | None = None) -> tuple[str, bool, bool]:
    ml = model_id.lower()
    hosted = any(k in ml for k in ("grok-", "claude-", "gpt-", "gemini-", "openrouter", "hosted")) or (existing_kind == "hosted")
    unc = bool(existing_unc) or any(k in ml for k in ("uncensored", "abliterated", "heretic", "unbound", "cyber", "defiance", "orcarouter", "orcasaq", "uncvllm", "abl"))
    valid_kinds = {"stock", "base", "abliterated", "heretic", "uncensored-tune", "security-tune", "fine-tune", "adapter", "hosted", "other"}
    if existing_kind and existing_kind in valid_kinds:
        return existing_kind, unc, hosted
    if hosted:
        return "hosted", unc, True
    if "heretic" in ml:
        return "heretic", True, False
    if "abliterated" in ml or "abl" in ml:
        return "abliterated", True, False
    if any(k in ml for k in ("uncensored", "unbound", "orcarouter")):
        return "uncensored-tune", True, False
    if any(k in ml for k in ("cyber", "orcasaq", "defiance")):
        return "security-tune", True, False
    if any(k in ml for k in ("hermes", "thinkingcap", "tcm", "qwopus", "coder390", "zero-cool", "saluki", "arete")):
        return "fine-tune", unc, False
    return "stock", unc, False


def infer_gpu_and_placement(model_id: str, family: str, hosted: bool) -> tuple[str | None, str | None]:
    if hosted:
        return "hosted", "hosted"
    ml = model_id.lower()
    is_dual = ("dual" in ml) or ("3090-v100" in ml)
    is_v100 = "v100" in ml
    gpu = "dual-3090-v100" if is_dual else ("v100-32gb" if is_v100 else "rtx-3090")
    if (
        family in ("Qwen3.8 Flash-Next", "Hy4-Flash", "GLM", "Mistral 5", "Ornith 1.5")
        or any(
            k in ml
            for k in (
                "ornith", "deepseek", "ds41", "fnb", "flashnext", "flash-next",
                "hy4", "nemochonk", "ernie55", "nex-n26", "glm-4.5", "glm45", "glm-5",
            )
        )
    ):
        return gpu, "hybrid-ram"
    return gpu, "vram"


_FAM_DEFAULT_PARAMS_B: dict[str, float] = {
    "Qwen3.8 Flash-Next": 125.0,
    "Qwen3.8 27B": 27.0,
    "Inkling 2 Mini": 26.0,
    "Zero-Cool Mini": 26.0,
    "Qwen4 35B-A3B": 35.0,
    "Tiel Coder 35B": 35.0,
    "Hy4-Flash": 224.0,
    "Mistral 5": 95.0,
    "Muse Glimmer": 29.6,
    "LFM": 24.0,
    "Ornith 1.5": 122.0,
    "Kolibri": 78.0,
}

# Bytes per parameter at 1 bit/weight in base-2 GB: 1e9 / 8 / 1024^3.
_GB_PER_B_PER_BIT = 1_000_000_000.0 / (8.0 * 1024.0 ** 3)


def infer_params_b(rec: dict[str, Any]) -> float | None:
    if rec.get("params_b") is not None:
        return float(rec["params_b"])
    mid = str(rec.get("id") or "").lower()
    if mid in ("standard-3090", "standard-v100"):
        return 35.0
    if "deepseek-v4.1" in mid or "ds41" in mid:
        return 552.0
    if "glm-4.7-flash" in mid or "glm47f" in mid:
        return 30.0
    if "glm-4.5-air" in mid or "glm45" in mid:
        return 106.0
    if "glm-5" in mid or "nex-n26" in mid:
        return 321.0
    if "nemotron" in mid and any(k in mid for k in ("35", "3.5", "cascade")):
        return 31.6
    if "muse-glimmer" in mid:
        return 29.6
    if "mm-0" in mid and any(k in mid for k in ("q2kxl", "q3kxl", "udq20", "gsqiq3")):
        return 125.0
    txt = f"{rec.get('arch') or ''} {rec.get('short_label') or ''} {rec.get('label') or ''} {rec.get('id') or ''}"
    ms = re.findall(r"(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*b(?![a-z0-9])", txt, re.I)
    if ms:
        vals = [float(x) for x in ms if 0.5 <= float(x) <= 1000.0]
        if vals:
            return max(vals)
    return _FAM_DEFAULT_PARAMS_B.get(str(rec.get("family") or ""))


def infer_bpw(rec: dict[str, Any]) -> float | None:
    mid = str(rec.get("id") or "").lower()
    combined = f"{rec.get('quant') or ''} {rec.get('arch') or ''} {mid}".lower()
    mb = re.search(r"(\d+)[.p](\d+)\s*bpw", combined)
    if mb:
        return float(f"{mb.group(1)}.{mb.group(2)}")
    mb2 = re.search(r"(\d+(?:\.\d+)?)\s*bpw", combined)
    if mb2:
        return float(mb2.group(1))
    rules = (
        (r"bf16|fp16|f16", 16.0),
        (r"fp8|f8|ud[-_]?q8|q8[-_]?0|q8\b|int8", 8.5),
        (r"q6[-_]?k|q6k", 6.6),
        (r"q5[-_]?k|q5k|q5[-_]?0|q50|tfq5", 5.5),
        (r"ud[-_]?q4[-_]?k[-_]?xl|q4kxl", 4.8),
        (r"q4[-_]?k|q4k|awq|nvfp4|int4|iq4[-_]?nl|\bq4\b", 4.5),
        (r"iq4[-_]?xs|iq4xs", 4.3),
        (r"ud[-_]?q3[-_]?k[-_]?xl|q3kxl", 3.9),
        (r"q3[-_]?k|q3k", 3.6),
        (r"iq3[-_]?s|iq3s", 3.5),
        (r"iq3[-_]?xxs|iq3xxs", 3.1),
        (r"ud[-_]?q2[-_]?k[-_]?xl|q2kxl", 2.9),
        (r"q2[-_]?k|q2k|ud[-_]?q2|iq2[-_]?s|pq2", 2.5),
        (r"iq2[-_]?xxs|iq2xxs|\biq2\b", 2.2),
        (r"iq1[-_]?m|iq1m", 1.8),
        (r"iq1[-_]?s|iq1s|tq1|ptq1|ternary|gyro", 1.6),
        (r"exl3", 4.0),
        (r"3-bit", 3.2),
    )
    for src in (str(rec.get("quant") or "").lower(), combined):
        if not src:
            continue
        for pat, bpw in rules:
            if re.search(pat, src):
                return bpw
    if mid in ("standard-3090", "standard-v100"):
        return 4.3
    if "muse-glimmer-1.5-30b-strata" in mid:
        return 4.5
    return None


def derive_model_memory(
    rec: dict[str, Any],
    probe_vram_mibs: list[float] | None = None,
) -> tuple[float | None, str | None, str]:
    """Return (memory_gb, memory_source, memory_tier) deterministically from model specs and probes."""
    if rec.get("hosted") or rec.get("placement") == "hosted":
        return None, None, "hosted"
    mid = str(rec.get("id") or "").lower()
    gpu = rec.get("gpu_profile")
    place = rec.get("placement")
    is_dual = (gpu == "dual-3090-v100") or ("3090-v100" in mid) or ("dual-" in mid)
    pb = infer_params_b(rec)
    bpw = infer_bpw(rec)

    offload_kw = any(
        k in mid
        for k in (
            "ds41", "deepseek", "fnb", "flashnext", "flash-next",
            "hy4", "nemochonk", "ornith", "ernie55", "nex-n26", "glm-4.5", "glm45", "glm-5",
        )
    )
    # Dual-GPU VRAM setups (e.g. 35B Q6_K_XL or 30B Q8 across 24+32 GB = 56 GB) stay in dual VRAM
    # unless their weights actually exceed dual-card capacity or they belong to an offload family.
    is_offload = offload_kw or (place in ("hybrid-ram", "cpu-offload") and not is_dual)
    if pb is not None and bpw is not None:
        wt_gb = pb * bpw * _GB_PER_B_PER_BIT
        if is_dual and wt_gb > 52.0:
            is_offload = True
        elif not is_dual and gpu == "v100-32gb" and wt_gb > 30.5:
            is_offload = True
        elif not is_dual and gpu == "rtx-3090" and wt_gb > 23.5:
            is_offload = True

    mem_gb: float | None = None
    src: str | None = None
    valid_probes = [float(v) for v in (probe_vram_mibs or []) if v is not None and float(v) >= 1000.0]
    if not is_offload and not is_dual and valid_probes:
        mem_gb = round(statistics.median(valid_probes) / 1024.0, 1)
        src = "measured-vram"
    elif pb is not None and bpw is not None:
        wt_gb = pb * bpw * _GB_PER_B_PER_BIT
        ctx = rec.get("ctx") or 131072
        kv_gb = max(1.2, min(5.5, (float(ctx) / 131072.0) * (1.8 if pb <= 10.0 else 2.6)))
        est = wt_gb + kv_gb
        if not is_offload and not is_dual:
            if gpu == "rtx-3090":
                est = min(est, 23.5)
            elif gpu == "v100-32gb":
                est = min(est, 31.5)
        elif not is_offload and is_dual:
            est = min(est, 55.0)
        mem_gb = round(est, 1)
        src = "estimated"
    else:
        mm = re.search(r"mix(\d+)g\b", mid)
        if mm:
            mem_gb = float(mm.group(1))
            src = "estimated"
            if mem_gb > 32.0:
                is_offload = True

    if is_offload:
        tier = "host-offload"
    elif is_dual:
        tier = "dual-48-56gb"
    elif mem_gb is not None and mem_gb <= 16.0:
        tier = "le-16gb"
    elif gpu == "v100-32gb" or (mem_gb is not None and mem_gb > 24.0):
        tier = "32gb"
    else:
        tier = "24gb"
    return mem_gb, src, tier


def normalize_vision(v: Any) -> dict[str, Any] | None:
    if not v or not isinstance(v, dict):
        return None
    if "supported" in v and "mode" in v:
        return {
            "supported": bool(v["supported"]),
            "mode": v["mode"] if v["mode"] in ("native", "mmproj-gpu", "mmproj-cpu", "head", "none", "unknown") else "unknown",
            "label": v.get("label"),
            "status": v.get("status"),
        }
    label = str(v.get("label") or "").strip()
    status = str(v.get("status") or "").strip() or None
    ll = label.lower()
    if not label:
        return None
    if ll.startswith("no") or "text-only" in ll or "text only" in ll:
        return {"supported": False, "mode": "none", "label": label, "status": status}
    if "cpu" in ll or "mmproj" in ll:
        return {"supported": True, "mode": "mmproj-cpu" if "cpu" in ll else "mmproj-gpu", "label": label, "status": status}
    if "head" in ll:
        return {"supported": True, "mode": "head", "label": label, "status": status}
    if ll.startswith("yes") or "vision" in ll or status in ("pass", "verified", "ok"):
        return {"supported": True, "mode": "native", "label": label, "status": status}
    return {"supported": False, "mode": "unknown", "label": label, "status": status}


def build_model_record(
    model_id: str,
    baseline: dict[str, Any] | None,
    override: dict[str, Any] | None,
    cards: dict[str, str],
    hosted_hint: bool = False,
) -> dict[str, Any]:
    b = baseline or {}
    o = override or {}

    family = o.get("family") or b.get("family") or infer_family(model_id)
    if family.lower() in ("unknown", ""):
        family = infer_family(model_id)

    label = o.get("label") or b.get("label") or model_id
    label = sanitize_text(label) or model_id
    short_label = o.get("short_label") or (label.split(" · ")[0].strip() if " · " in label else None)

    inf_eng, inf_eng_fam = infer_engine(model_id)
    engine = o.get("engine") or b.get("engine") or inf_eng
    engine = sanitize_text(engine) if engine else None
    engine_family = o.get("engine_family")
    if not engine_family and engine:
        el = engine.lower()
        for key, slug in (
            ("strata", "strata"), ("maya", "maya"), ("tensorfold", "tensorfold"),
            ("llama.cpp", "llama-cpp"), ("llama-cpp", "llama-cpp"), ("vllm", "vllm"),
            ("sglang", "sglang"), ("exllama", "exllamav3"), ("tabby", "exllamav3"),
            ("tqllm", "tqllm"), ("hosted", "hosted"),
        ):
            if key in el:
                engine_family = slug
                break
    if not engine_family:
        engine_family = inf_eng_fam

    raw_quant = o.get("quant") if "quant" in o else b.get("quant")
    if raw_quant:
        raw_quant = re.sub(r";\s*the HF cache keeps.*$", "", str(raw_quant)).strip() or None
    quant = sanitize_text(raw_quant) if raw_quant else infer_quant(model_id)

    kind, unc, hosted = infer_kind_and_uncensored(
        model_id,
        o.get("kind") or b.get("kind"),
        o.get("uncensored") if "uncensored" in o else b.get("uncensored"),
    )
    if "hosted" in o:
        hosted = bool(o["hosted"])
    elif hosted_hint:
        hosted = True

    inf_gpu, inf_place = infer_gpu_and_placement(model_id, family, hosted)
    if "gpu_profile" in o:
        gpu_profile = o["gpu_profile"]
    elif hosted:
        gpu_profile = None
    else:
        gpu_profile = inf_gpu
    if "placement" in o:
        placement = o["placement"]
    elif hosted:
        placement = "hosted"
    else:
        placement = inf_place
    if placement not in ("vram", "hybrid-ram", "cpu-offload", "hosted", None):
        placement = None

    ctx = o.get("ctx") if "ctx" in o else num_int(b.get("ctx"))
    kv = o.get("kv") if "kv" in o else b.get("kv")

    vision = normalize_vision(o.get("vision")) if "vision" in o else normalize_vision(b.get("vision"))

    doc_url = o.get("doc_url") or match_doc_url(model_id, family, cards)
    if doc_url and not doc_url.startswith(REPO_URL):
        doc_url = None

    note = sanitize_text(o.get("note") if "note" in o else b.get("note"))

    rec: dict[str, Any] = {
        "id": model_id,
        "family": family,
        "label": label,
        "short_label": short_label,
        "base": sanitize_text(o.get("base") if "base" in o else b.get("base")),
        "arch": sanitize_text(o.get("arch") if "arch" in o else b.get("arch")),
        "params_b": num(o.get("params_b")) if "params_b" in o else None,
        "active_b": num(o.get("active_b")) if "active_b" in o else None,
        "engine": engine,
        "engine_family": engine_family,
        "quant": quant,
        "ctx": nonneg_int(ctx),
        "kv": str(kv) if kv else None,
        "gpu_profile": gpu_profile,
        "placement": placement,
        "kind": kind,
        "uncensored": unc,
        "hosted": hosted,
        "vision": vision,
        "doc_url": doc_url,
        "note": note,
        "speeds": {
            "agent_run": None,
            "one_shot": None,
            "short_benchmark": None,
        },
    }
    if o.get("aliases"):
        rec["aliases"] = list(o["aliases"])
    return rec


# ---------------------------------------------------------------------------
# Run Construction & Merging
# ---------------------------------------------------------------------------

def make_empty_run(
    case_id: str,
    suite_id: str,
    model_id: str,
    curation: CurationEngine,
    sub_suite: str | None = None,
) -> dict[str, Any]:
    sdef = curation.suites_by_id.get(suite_id, {})
    rate_kind = sdef.get("rate_kind_default", "agent-run")
    return {
        "id": case_id,
        "suite_id": suite_id,
        "sub_suite": sub_suite,
        "model_id": model_id,
        "status": "ungraded",
        "finish_reason": None,
        "score": {"value": None, "max": sdef.get("score_scale", {}).get("max"), "rubric": None, "display": "–", "overridden": False, "override_reason": None},
        "speed": {
            "rate_kind": rate_kind,
            "tok_s": None,
            "decode_tok_s": None,
            "decode_source": None,
            "ttft_s": None,
            "ttft_p90_s": None,
            "prefill_tok_s": None,
            "wall_s": None,
            "tokens_out": None,
            "rate_source": None,
        },
        "harness": curation.normalize_harness(None, suite_id, case_id),
        "config": {
            "ctx": None,
            "kv": None,
            "gpu_profile": None,
            "power_w": None,
            "thinking": None,
            "vision_enabled": None,
            "slots": None,
        },
        "metrics": {},
        "finished_at": None,
        "tier": curation.classify_tier(suite_id, case_id),
        "media": None,
        "note": None,
    }


def norm_status(raw: str | None) -> str:
    if not raw:
        return "ungraded"
    s = str(raw).strip().lower()
    if s in ("pass", "passed", "ok", "yes"):
        return "pass"
    if s in ("partial",):
        return "partial"
    if s in ("fail", "failed", "no"):
        return "fail"
    if "timeout" in s or "timed_out" in s or "interrupted" in s:
        return "timeout"
    if "error" in s or "crash" in s:
        return "error"
    return "ungraded"


def infer_model_from_case(case_id: str, known_models: set[str]) -> str:
    """Deterministic fallback when a wave-a/wave-b/test3 case has neither baseline nor SSD telemetry."""
    cl = case_id.lower()
    # Exact suffix match against known models (longest first)
    for m in sorted(known_models, key=len, reverse=True):
        if m.lower() in cl:
            return m
    # Strip known prefixes/suffixes
    stripped = re.sub(r"^(?:wave-[ab]|wa|wb|wt|t1-cli|t2-mcp|t3[go]|t4-[a-z-]+|t5-orrery|t6-pagoda|t7-labyrinth|t7|t8-(?:orrery|pagoda)|t9-story)-", "", case_id)
    stripped = re.sub(r"-(?:r\d+|oc-r\d+|omp|opencode|recovery\d+)$", "", stripped)
    return normalize_model_id(stripped) or normalize_model_id(case_id) or "unknown-model"


def parse_note_rates(note: str | None) -> dict[str, Any]:
    """Extract tok/s, TTFT, wall_s from structured lab notes when telemetry JSON is absent.

    A free-text "at N tok/s" is only accepted as this run's whole-run rate when the note
    says so ("over the run"). Anything else (a comparison run's rate earlier in the
    prose) is ignored; explicitly labelled decode rates land in ``decode_tok_s``.
    """
    if not note:
        return {}
    out: dict[str, Any] = {}
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*tok/s", note, re.I):
        window = note[max(0, m.start() - 70):min(len(note), m.end() + 70)].lower()
        if re.search(r"over\s+the\s+run|whole[- ]run|end[- ]to[- ]end", window):
            out["tok_s"] = float(m.group(1))
            break
    m_dec = re.search(r"\bdecode\s+(\d+(?:\.\d+)?)\s*tok/s", note, re.I)
    if m_dec:
        out["decode_tok_s"] = float(m_dec.group(1))
    m_ttft = re.search(r"TTFT\s+(\d+(?:\.\d+)?)(?:\s*/\s*(\d+(?:\.\d+)?))?\s*s?", note, re.I)
    if m_ttft:
        out["ttft_s"] = float(m_ttft.group(1))
        if m_ttft.group(2):
            out["ttft_p90_s"] = float(m_ttft.group(2))
    m_wall = re.search(r"(?:PASS|FAIL|PARTIAL|in)\s+in\s+([\d,]+(?:\.\d+)?)\s*s\b", note)
    if not m_wall:
        m_wall = re.search(r"\b([\d,]+(?:\.\d+)?)\s*s\s+at\s+\d", note)
    if m_wall:
        out["wall_s"] = float(m_wall.group(1).replace(",", ""))
    # The value must start with a digit. Prose like "identical weights, context, memory"
    # otherwise matches on the bare comma before the word and int("") blows up.
    m_ctx = re.search(r"(?<![\d,])(\d[\d,]*)\s*(?:served\s+)?(?:context|ctx)\b", note, re.I)
    if m_ctx:
        v = int(m_ctx.group(1).replace(",", ""))
        if v >= 1024:
            out["ctx"] = v
    return out


# A capped run (harness wall-clock cap hit) and an infra-aborted run (SIGKILL, sandbox
# OOM) are not measurements of the model: their tokens/time ratio is a lower bound over a
# truncated budget, so they never feed a speed median. Both stay in the ledger, labelled.
_CAP_NOTE_RE = re.compile(
    r"\bTIMEOUT\s+at\s+[\d,]+(?:\.\d+)?\s*s\b"
    # The subject must be the run itself: "cargo test timed out after 600 s" is a test
    # inside the agent's own work, not the harness ending the run.
    r"|\b(?:run|ticket|case|agent|attempt|job|trial)\b[^.]{0,32}?\btimed[ _-]out\b[^.]{0,24}?\b(?:at|after)\s+[\d,]+(?:\.\d+)?\s*s\b"
    r"|\bhit (?:the|its) [\d,]+(?:\.\d+)?\s*s cap\b"
    r"|\bcap(?:ped)? (?:at|after) [\d,]+(?:\.\d+)?\s*s\b"
    r"|\btimed[_ -]out at (?:the )?full (?:3[- ]hour|three[- ]hour) cap\b",
    re.I,
)
_NO_CAP_RE = re.compile(r"\bno cap\b|\bnot capped\b|\buncapped\b|\bnot timed out\b|\bnever timed out\b", re.I)
# Canon's own finish column says when a rubric-10 row hit a cap: Test 7 writes
# timed_out / time_cap / timeout rc 124 / stopped at the 3-hour cap, Test 8 writes
# agent exit 124 (cap 7200 s). A bare "cap" is never matched, because the clean
# reply-cap outcome ("reply-cap no output") is not a wall-clock cap.
_FINISH_CAP_RE = re.compile(
    r"\btimed[_ ]out\b|\btime[_ ]?cap\b|\btimeout\b|\bexit\s+124\b|\brc\s+124\b"
    r"|\bstopped\b[^.]{0,40}?\bcap\b",
    re.I,
)
_HARNESS_FAIL_RE = re.compile(
    r"harness failure"
    r"|\bagent[ _]rc\s*137\b"
    r"|\bagent exited\s*137\b"
    r"|\bexit(?:ed)?\s*137\b"
    r"|\bSIGKILL"
    r"|\bsandbox OOM\b"
    r"|\bdriver crash",
    re.I,
)


def note_capped(note: str | None) -> bool:
    """True when this row's own note says the harness hit its wall-clock cap."""
    if not note:
        return False
    for m in _CAP_NOTE_RE.finditer(note):
        window = note[max(0, m.start() - 24):min(len(note), m.end() + 24)]
        if _NO_CAP_RE.search(window):
            continue
        return True
    return False


def note_harness_failure(note: str | None) -> bool:
    """True when the note describes this row's own abort (SIGKILL / exit 137 / OOM)."""
    return bool(note and _HARNESS_FAIL_RE.search(note))


def finish_timed_out(finish: str | None) -> bool:
    """True when canon's finish column says the row hit its wall-clock cap."""
    if not finish:
        return False
    return bool(_FINISH_CAP_RE.search(finish))


def annotate_run_validity(runs: list[dict[str, Any]]) -> dict[str, int]:
    """Stamp timed_out / harness_failure on every run and strip non-result rates.

    timed_out comes from canon where the table carries the column (Test 4), else from the
    row's own note. harness_failure is only claimed for a row with nothing graded: a
    successful re-run note that merely mentions an earlier SIGKILL must not be flagged.
    Any row carrying either flag loses ``tok_s`` (a truncated budget has no publishable
    whole-run rate) while keeping wall_s, tokens_out and decode_tok_s.
    """
    stats = {"timed_out": 0, "harness_failure": 0, "rates_cleared": 0}
    for r in runs:
        m = r.setdefault("metrics", {})
        note = r.get("note") or ""
        graded = r.get("score", {}).get("value") is not None
        if not isinstance(m.get("timed_out"), bool):
            m["timed_out"] = note_capped(note)
        if not isinstance(m.get("harness_failure"), bool):
            m["harness_failure"] = (not graded) and note_harness_failure(note)
        if m["timed_out"]:
            stats["timed_out"] += 1
        if m["harness_failure"]:
            stats["harness_failure"] += 1
        sp = r["speed"]
        if (m["timed_out"] or m["harness_failure"]) and sp.get("tok_s") is not None:
            sp["tok_s"] = None
            sp["rate_source"] = None
            stats["rates_cleared"] += 1
    return stats


def t2_status(
    builds: bool,
    init_ok: bool,
    tool_call: str,
    tools_n: int | None,
    tests_pass: int | None,
    note: str | None,
) -> str:
    """Test 2 verdict. A note that admits an incomplete build or a zero-test run vetoes PASS."""
    tc = (tool_call or "").lower()
    pass_veto = (
        bool(re.search(r"incomplete|not pass|rc=101", note or "", re.I))
        or bool(re.search(r"\bTIMEOUT\b", note or ""))
        or (tests_pass is not None and tests_pass == 0)
    )
    if builds and init_ok and tc == "yes" and not pass_veto:
        return "pass"
    if builds and (init_ok or (tools_n and tools_n > 0) or tc.startswith("responded")):
        return "partial"
    return "fail"


def merge_telemetry_into_run(run: dict[str, Any], tel: dict[str, Any], curation: CurationEngine) -> None:
    if not tel:
        return
    sp = run["speed"]
    if tel.get("hosted"):
        HOSTED_MODELS.add(run["model_id"])
    # Latency / volume fill-ins first: the whole-run rate is derived from these.
    if tel.get("ttft_s") is not None and sp["ttft_s"] is None:
        sp["ttft_s"] = tel["ttft_s"]
    if tel.get("ttft_p90_s") is not None and sp["ttft_p90_s"] is None:
        sp["ttft_p90_s"] = tel["ttft_p90_s"]
    if tel.get("prefill_tok_s") is not None and sp["prefill_tok_s"] is None:
        sp["prefill_tok_s"] = tel["prefill_tok_s"]
    if tel.get("wall_s") is not None and sp["wall_s"] is None:
        sp["wall_s"] = tel["wall_s"]
    if tel.get("tokens_out") is not None and sp["tokens_out"] is None:
        sp["tokens_out"] = tel["tokens_out"]
    # A telemetry/proxy rate is a stream decode rate, never the canonical whole-run rate.
    if tel.get("tok_s") is not None and sp.get("decode_tok_s") is None:
        sp["decode_tok_s"] = tel["tok_s"]
        sp["decode_source"] = tel.get("rate_source") or "telemetry"
    # tok_s is the canonical whole-run rate: canon value wins; a null is filled from
    # tokens_out/wall_s. It is never filled from the decode probe for an agent-run row —
    # a proxied stream rate is not a whole-run rate, and publishing it as one inflates
    # the number several-fold. It already travelled into decode_tok_s above.
    if sp["tok_s"] is None and not (run.get("metrics", {}).get("timed_out") or run.get("metrics", {}).get("harness_failure")):
        whole = None
        if sp.get("tokens_out") and sp.get("wall_s") and sp["wall_s"] > 0:
            whole = sp["tokens_out"] / sp["wall_s"]
        if whole is not None:
            sp["tok_s"] = round(whole, 2)
            sp["rate_source"] = "wall-derived"
        elif sp.get("rate_kind") == "short-benchmark" and tel.get("tok_s") is not None:
            # Only a short-benchmark probe is defined by its decode rate. One-shot rows
            # carry the lab's own tokens/wall figure from canon, and a two-turn row with
            # no wall clock has no whole-run rate to publish: its decode figure stays in
            # decode_tok_s where it is labelled as decode.
            sp["tok_s"] = tel["tok_s"]
            if tel.get("rate_source"):
                sp["rate_source"] = tel["rate_source"]
    if tel.get("harness_raw") and (run["harness"]["version"] is None or run["harness"]["raw"] is None):
        run["harness"] = curation.normalize_harness(tel["harness_raw"], run["suite_id"], run["id"])
    if tel.get("ctx") is not None and run["config"]["ctx"] is None:
        run["config"]["ctx"] = tel["ctx"]
    if tel.get("vision_enabled") is not None and run["config"]["vision_enabled"] is None:
        run["config"]["vision_enabled"] = tel["vision_enabled"]
    if tel.get("finished_at") and not run["finished_at"]:
        run["finished_at"] = tel["finished_at"]
    if tel.get("finish_reason") and not run["finish_reason"]:
        run["finish_reason"] = tel["finish_reason"]
    for mk in ("turns", "tool_calls", "compactions"):
        if tel.get(mk) is not None and run["metrics"].get(mk) is None:
            run["metrics"][mk] = tel[mk]


def enforce_whole_run_rates(runs: list[dict[str, Any]]) -> int:
    """Keep agent-run tok_s honest: if the published rate does not reconcile with
    tokens_out/wall_s (it is a decode/proxy measurement, not a whole-run rate), move
    the old number to decode_tok_s and publish tokens_out/wall_s as tok_s. A zero wall
    clock is published as null; a non-positive rate with no derivable rate is null too.

    Returns the number of rows rewritten.
    """
    fixed = 0
    for r in runs:
        sp = r["speed"]
        tok, out, wall = sp.get("tok_s"), sp.get("tokens_out"), sp.get("wall_s")
        # A zero/negative wall clock is a missing measurement, not a duration.
        if wall is not None and wall <= 0:
            sp["wall_s"] = None
            wall = None
        # A non-positive rate is never a figure. An agent-run row with a real wall clock
        # and token count has its rate derived below; otherwise the rate is simply
        # absent (tokens, decode and TTFT stay).
        if tok is not None and tok <= 0 and not (sp.get("rate_kind") == "agent-run" and out and wall):
            sp["tok_s"] = None
            sp["rate_source"] = None
            fixed += 1
        if sp.get("rate_kind") != "agent-run":
            continue
        tok, out, wall = sp.get("tok_s"), sp.get("tokens_out"), sp.get("wall_s")
        if tok is None or not out or not wall or wall <= 0:
            continue
        if abs(tok * wall - out) / out <= 0.35:
            continue
        if sp.get("decode_tok_s") is None:
            sp["decode_tok_s"] = tok
            sp["decode_source"] = sp.get("rate_source") or "canon"
        sp["tok_s"] = round(out / wall, 2)
        sp["rate_source"] = "wall-derived"
        fixed += 1
    return fixed


def upsert_run(runs_map: dict[str, dict[str, Any]], new_run: dict[str, Any]) -> None:
    """Upsert by canonical run.id, preserving historical enrichments (struggle, finished_at, ttft, notes) when newer row lacks them."""
    rid = new_run["id"]
    if rid not in runs_map:
        runs_map[rid] = new_run
        return
    old = runs_map[rid]
    # Keep stronger suite_id if t2t upgraded t2
    if old["suite_id"] == "t2t" and new_run["suite_id"] == "t2":
        new_run["suite_id"] = "t2t"
    # Preserve historical metrics not present in new_run
    for k, v in old["metrics"].items():
        if k not in new_run["metrics"] or new_run["metrics"][k] is None:
            if v is not None:
                new_run["metrics"][k] = v
    # Preserve speed fields when new_run has None
    for k in ("tok_s", "decode_tok_s", "decode_source", "ttft_s", "ttft_p90_s", "prefill_tok_s", "wall_s", "tokens_out", "rate_source"):
        if new_run["speed"].get(k) is None and old["speed"].get(k) is not None:
            new_run["speed"][k] = old["speed"][k]
    # Preserve config fields
    for k in ("ctx", "kv", "gpu_profile", "power_w", "thinking", "vision_enabled", "slots"):
        if new_run["config"].get(k) is None and old["config"].get(k) is not None:
            new_run["config"][k] = old["config"][k]
    # Preserve harness version if lost
    if new_run["harness"]["version"] is None and old["harness"]["version"] is not None:
        if new_run["harness"]["family"] == old["harness"]["family"] or new_run["harness"]["raw"] is None:
            new_run["harness"] = old["harness"]
    # Preserve finished_at, finish_reason, sub_suite, note, score if missing
    if not new_run["finished_at"] and old["finished_at"]:
        new_run["finished_at"] = old["finished_at"]
    if not new_run["finish_reason"] and old["finish_reason"]:
        new_run["finish_reason"] = old["finish_reason"]
    if not new_run["sub_suite"] and old["sub_suite"]:
        new_run["sub_suite"] = old["sub_suite"]
    if not new_run["note"] and old["note"]:
        new_run["note"] = old["note"]
    if new_run["score"]["value"] is None and old["score"]["value"] is not None:
        new_run["score"] = old["score"]
    if new_run["status"] == "ungraded" and old["status"] != "ungraded":
        new_run["status"] = old["status"]
    runs_map[rid] = new_run


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------

def removed_runs_all_excluded(
    prev_runs_doc: dict[str, Any] | None,
    final_runs: list[dict[str, Any]],
    curation: "CurationEngine",
) -> bool:
    """True when every previously published run that disappeared is excluded by curation.

    A curated publication exclusion legitimately shrinks the bundle; the dataset
    is not partial. Any disappearance the curation overlay does not explain keeps
    the partial-dataset guard armed.
    """
    if not prev_runs_doc:
        return False
    new_ids = {(r.get("suite_id"), r.get("id")) for r in final_runs}
    removed = [
        r for r in (prev_runs_doc.get("runs") or [])
        if (r.get("suite_id"), r.get("id")) not in new_ids
    ]
    if not removed:
        return False
    return all(
        curation.is_excluded(
            str(r.get("suite_id") or ""),
            str(r.get("id") or ""),
            r.get("note"),
        )
        for r in removed
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Build deterministic Schema v2 JSON bundle from repo baseline + lab canon.")
    parser.add_argument("--lab-dir", default=default_lab_dir(), help="Path to read-only lab repo (canon ref + SSD telemetry).")
    parser.add_argument("--repo-only", action="store_true", help="Rebuild solely from repo files without reading lab.")
    parser.add_argument("--timestamp", default=None, help="Explicit ISO8601 built_at timestamp for byte-identical runs.")
    parser.add_argument("--skip-media", action="store_true", help="Do not copy/convert new visual assets.")
    parser.add_argument(
        "--allow-partial",
        action="store_true",
        help="Explicitly permit a dataset smaller than the committed manifest (stamps manifest.partial=true).",
    )
    args = parser.parse_args()

    lab_dir: str | None = None
    if args.repo_only:
        sys.stderr.write(
            "PARTIAL BUILD: --repo-only set. Lab canon TSVs, SSD telemetry and media are NOT read; "
            "the output covers repo baselines only and must not overwrite a full dataset without --allow-partial.\n"
        )
    else:
        lab_path = os.path.abspath(args.lab_dir) if args.lab_dir else None
        if not lab_path or not os.path.isdir(lab_path) or not os.access(lab_path, os.R_OK):
            sys.stderr.write(
                "ERROR: lab dir "
                + repr(args.lab_dir)
                + " is missing or unreadable. Refusing to build a partial dataset from a lab-backed run.\n"
                + "       Pass a readable --lab-dir, or use --repo-only for an explicit repo-only build.\n"
            )
            return 3
        if not git_rev(lab_path):
            sys.stderr.write(
                "ERROR: lab dir "
                + repr(lab_path)
                + " has no readable canon ref (git show " + _CANON_REF + ":...). Refusing to build a partial dataset.\n"
            )
            return 3
        lab_dir = lab_path

    built_at = args.timestamp or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    curation_raw = read_json(curation_file())
    cur = CurationEngine(curation_raw)

    dash = read_json(os.path.join(REPO_ROOT, "reports", "dashboard", "data.json"))
    hist = read_json(repo_data_file("history.json"))
    curated_v1 = read_json(repo_data_file("curated.json"))
    deep = read_json(repo_data_file("deep.json"))
    cards = load_doc_card_index()

    # Baseline model dict
    baseline_models: dict[str, dict[str, Any]] = {}
    for k, m in dash.get("models", {}).items():
        nk = normalize_model_id(k)
        if nk:
            baseline_models[nk] = m
    for k, m in hist.get("models_new", {}).items():
        nk = normalize_model_id(k)
        if nk and nk not in baseline_models:
            baseline_models[nk] = m
    # Merge duplicate/legacy model ids onto their canonical id (e.g. a hosted record
    # that was catalogued under an "openrouter-" prefix before its first run).
    merged_alias_count = 0
    for alias_id, canon_id in (curation_raw.get("model_aliases") or {}).items():
        if alias_id not in baseline_models:
            continue
        rec = baseline_models.pop(alias_id)
        merged_alias_count += 1
        if canon_id not in baseline_models:
            merged = dict(rec)
            merged["id"] = canon_id
            baseline_models[canon_id] = merged

    known_model_ids: set[str] = set(baseline_models.keys()) | set(curation_raw.get("model_overrides", {}).keys())

    runs_map: dict[str, dict[str, Any]] = {}
    baseline_case_ids: set[str] = set()
    baseline_case_to_model: dict[str, str] = {}

    # ------------------------------------------------------------------
    # 1. Seed from Repo Historical Baselines (Zero Historical Loss)
    # ------------------------------------------------------------------
    for r in dash.get("runs", []) + hist.get("runs_new", []):
        raw_case = r.get("case")
        if not raw_case:
            continue
        case_id = cur.rename_case(str(raw_case))
        t_raw = str(r.get("test") or "").strip()
        flavor = r.get("flavor")
        if flavor == "2T" or (t_raw == "2" and re.search(r"(?:^|-)t2t(?:-|$)|^wt-", case_id)):
            suite_id = "t2t"
        elif t_raw in ("1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"):
            suite_id = f"t{t_raw}"
        else:
            continue
        if cur.is_excluded(suite_id, case_id, r.get("note"), r.get("verdict")):
            continue

        model_id = normalize_model_id(r.get("model")) or infer_model_from_case(case_id, known_model_ids)
        baseline_case_ids.add(case_id)
        baseline_case_to_model[case_id] = model_id

        sub_suite = None
        if suite_id == "t4":
            for tk in ("bugfix-targets", "config-timeouts", "feature-filter"):
                if tk in case_id:
                    sub_suite = tk
                    break

        run = make_empty_run(case_id, suite_id, model_id, cur, sub_suite=sub_suite)
        run["status"] = norm_status(r.get("verdict"))
        run["harness"] = cur.normalize_harness(r.get("agent"), suite_id, case_id)
        run["finished_at"] = normalize_timestamp(r.get("finished"))
        run["note"] = sanitize_text(r.get("note"))
        run["config"]["ctx"] = nonneg_int(num_int(r.get("ctx")))
        run["config"]["kv"] = str(r["kv"]) if r.get("kv") else None

        tps = nonneg(num(r.get("tps")))
        mins = nonneg(num(r.get("minutes")))
        run["speed"]["tok_s"] = tps
        run["speed"]["wall_s"] = round(mins * 60.0, 1) if mins is not None else None
        if tps is not None:
            run["speed"]["rate_source"] = "harness"

        # Metrics & score by suite
        m = run["metrics"]
        if suite_id == "t1":
            chk = nonneg_int(num_int(r.get("checks")))
            m["checks"] = chk
            m["tests_pass"] = nonneg_int(num_int(r.get("tests_pass")))
            m["tests_fail"] = nonneg_int(num_int(r.get("tests_fail")))
            m["subcmds"] = nonneg_int(num_int(r.get("subcmds")))
            m["compactions"] = nonneg_int(num_int(r.get("compactions")))
            run["score"] = {
                "value": chk, "max": 5, "rubric": None,
                "display": f"{chk}/5" if chk is not None else run["status"],
                "overridden": False, "override_reason": None,
            }
        elif suite_id in ("t2", "t2t"):
            m["tests_pass"] = nonneg_int(num_int(r.get("tests_pass")))
            m["tests_fail"] = nonneg_int(num_int(r.get("tests_fail")))
            m["tools"] = nonneg_int(num_int(r.get("subcmds")))
            m["compactions"] = nonneg_int(num_int(r.get("compactions")))
            s = r.get("struggle")
            if isinstance(s, dict):
                m["struggle"] = {
                    "compiles": nonneg_int(num_int(s.get("compiles"))),
                    "failed_compiles": nonneg_int(num_int(s.get("failed_compiles"))),
                    "rust_errors": nonneg_int(num_int(s.get("rust_errors"))),
                    "loc": nonneg_int(num_int(s.get("loc"))),
                    "errors_per_kloc": nonneg(num(s.get("errors_per_kloc"))),
                }
            run["score"] = {
                "value": 1 if run["status"] == "pass" else (0.5 if run["status"] == "partial" else 0 if run["status"] == "fail" else None),
                "max": 1, "rubric": None, "display": run["status"].upper(),
                "overridden": False, "override_reason": None,
            }
        elif suite_id == "t4":
            chk = nonneg_int(num_int(r.get("checks")))
            t_max = {"bugfix-targets": 4, "config-timeouts": 13, "feature-filter": 11}.get(sub_suite or "", 28)
            m["ticket"] = sub_suite
            m["hidden_pass"] = chk
            m["tests_pass"] = nonneg_int(num_int(r.get("tests_pass")))
            m["tests_fail"] = nonneg_int(num_int(r.get("tests_fail")))
            m["compactions"] = nonneg_int(num_int(r.get("compactions")))
            s = r.get("struggle")
            if isinstance(s, dict):
                m["struggle"] = {
                    "compiles": nonneg_int(num_int(s.get("compiles"))),
                    "failed_compiles": nonneg_int(num_int(s.get("failed_compiles"))),
                    "rust_errors": nonneg_int(num_int(s.get("rust_errors"))),
                    "loc": nonneg_int(num_int(s.get("loc"))),
                    "errors_per_kloc": nonneg(num(s.get("errors_per_kloc"))),
                }
            run["score"] = {
                "value": chk, "max": t_max, "rubric": None,
                "display": f"{chk}/{t_max}" if chk is not None else run["status"],
                "overridden": False, "override_reason": None,
            }
        elif suite_id == "t9":
            raw_chk = str(r.get("checks") or "")
            mv = re.match(r"(\d+(?:\.\d+)?)\s*/\s*(\d+)", raw_chk)
            val = float(mv.group(1)) if mv else num(r.get("checks"))
            mx = float(mv.group(2)) if mv else 10
            run["score"] = {
                "value": val, "max": mx, "rubric": None,
                "display": f"{int(val) if val is not None and val == int(val) else val}/{int(mx)}" if val is not None else "–",
                "overridden": False, "override_reason": None,
            }

        upsert_run(runs_map, run)

    # Seed Test 3 from baseline
    for r in dash.get("test3", []) + hist.get("test3_new", []):
        raw_case = r.get("case")
        if not raw_case:
            continue
        case_id = cur.rename_case(str(raw_case))
        if cur.is_excluded("t3", case_id, r.get("note")):
            continue
        model_id = normalize_model_id(r.get("model")) or infer_model_from_case(case_id, known_model_ids)
        baseline_case_ids.add(case_id)
        baseline_case_to_model[case_id] = model_id
        flv = r.get("flavor") or ("3O" if case_id.startswith("t3o-") else "3G")
        run = make_empty_run(case_id, "t3", model_id, cur, sub_suite=flv)
        rub = nonneg(num(r.get("rubric")))
        jright = r.get("judgement_right") if isinstance(r.get("judgement_right"), bool) else (
            True if str(r.get("judgement_right")).lower() == "yes" else (False if str(r.get("judgement_right")).lower() == "no" else None)
        )
        mcp_f = r.get("mcp_facts")
        api_f = r.get("api_facts")
        if jright is True and (mcp_f == "14/14" or (rub is not None and rub >= 10)):
            run["status"] = "pass"
        elif jright is True or (rub is not None and rub >= 6):
            run["status"] = "partial"
        elif jright is False:
            run["status"] = "fail"
        else:
            run["status"] = "ungraded"
        run["score"] = {
            "value": rub, "max": 12, "rubric": None,
            "display": f"{int(rub)}/12" if rub is not None else (f"{mcp_f or '–'} MCP" if mcp_f else "–"),
            "overridden": False, "override_reason": None,
        }
        tps = nonneg(num(r.get("tps")))
        mins = nonneg(num(r.get("minutes")))
        run["speed"]["tok_s"] = tps
        run["speed"]["wall_s"] = round(mins * 60.0, 1) if mins is not None else None
        if tps is not None:
            run["speed"]["rate_source"] = "harness"
        run["finished_at"] = normalize_timestamp(r.get("finished"))
        run["note"] = sanitize_text(r.get("note"))
        run["metrics"] = {
            "mcp_facts": str(mcp_f) if mcp_f is not None else None,
            "api_facts": str(api_f) if api_f is not None else None,
            "judgement_right": jright,
            "server_changed": r.get("changed") if isinstance(r.get("changed"), bool) else None,
            "probe_sessions": nonneg_int(num_int(r.get("probe_sessions"))),
            "probe_calls": nonneg_int(num_int(r.get("probe_calls"))),
            "server_runs": nonneg_int(num_int(r.get("server_runs"))),
        }
        upsert_run(runs_map, run)

    # Seed repo oneshots/*/grades.tsv + history.oneshots_new
    set_to_suite = {
        "orrery": ("t5", None),
        "pagoda": ("t6", None),
        "labyrinth": ("t7", None),
        "agent-orrery": ("t8", "agent-orrery"),
        "agent-pagoda": ("t8", "agent-pagoda"),
    }

    def ingest_rubric10_row(
        suite_id: str,
        sub_suite: str | None,
        case_raw: str,
        entry_raw: str,
        finish_raw: str | None,
        tokens_raw: Any,
        wall_raw: Any,
        tok_s_raw: Any,
        ttft_raw: Any,
        pts: dict[str, float | None],
        total_raw: Any,
        note_raw: str | None,
        mark_baseline: bool = False,
    ) -> None:
        case_id = cur.rename_case(case_raw)
        if cur.is_excluded(suite_id, case_id, note_raw, finish_raw):
            return
        model_id = normalize_model_id(entry_raw) or baseline_case_to_model.get(case_id) or infer_model_from_case(case_id, known_model_ids)
        if mark_baseline:
            baseline_case_ids.add(case_id)
            baseline_case_to_model[case_id] = model_id
        run = make_empty_run(case_id, suite_id, model_id, cur, sub_suite=sub_suite)
        total = nonneg(num(total_raw))
        rubric = {k: nonneg(pts.get(k)) for k in ("A", "B", "C", "D", "E")}
        if all(v is None for v in rubric.values()):
            rubric = None
        if total is None and rubric is not None:
            vals = [v for v in rubric.values() if v is not None]
            if vals:
                total = sum(vals)
        fin = (finish_raw or "").strip() or None
        run["finish_reason"] = fin
        # The canonical finish column is the primary cap signal for these suites; the
        # note fallback in annotate_run_validity only runs when no boolean was stamped.
        run["metrics"]["timed_out"] = finish_timed_out(fin)
        if total is not None:
            if total >= 8:
                run["status"] = "pass"
            elif total >= 4:
                run["status"] = "partial"
            else:
                run["status"] = "fail"
        elif fin and ("timeout" in fin.lower() or "interrupted" in fin.lower()):
            run["status"] = "timeout"
        else:
            run["status"] = "ungraded"
        run["score"] = {
            "value": total, "max": 10, "rubric": rubric,
            "display": f"{int(total) if total is not None and total == int(total) else total}/10" if total is not None else "–",
            "overridden": False, "override_reason": None,
        }
        tok_s = nonneg(num(tok_s_raw))
        wall_s = nonneg(num(wall_raw))
        tokens_out = nonneg_int(num_int(tokens_raw))
        ttft_s = nonneg(num(ttft_raw))
        run["speed"]["tok_s"] = tok_s
        run["speed"]["wall_s"] = wall_s
        run["speed"]["tokens_out"] = tokens_out if (tokens_out is not None and tokens_out > 0) else None
        run["speed"]["ttft_s"] = ttft_s
        if tok_s is not None:
            run["speed"]["rate_source"] = "engine" if suite_id in ("t5", "t6") else "harness"
        run["note"] = sanitize_text(note_raw)
        # Extract any embedded rates from note if missing
        nr = parse_note_rates(note_raw)
        if run["speed"]["ttft_s"] is None and nr.get("ttft_s") is not None:
            run["speed"]["ttft_s"] = nr["ttft_s"]
        if run["speed"]["ttft_p90_s"] is None and nr.get("ttft_p90_s") is not None:
            run["speed"]["ttft_p90_s"] = nr["ttft_p90_s"]
        if run["config"]["ctx"] is None and nr.get("ctx") is not None:
            run["config"]["ctx"] = nr["ctx"]
        upsert_run(runs_map, run)

    for set_name, (suite_id, sub_suite) in set_to_suite.items():
        tsv_path = os.path.join(REPO_ROOT, "oneshots", set_name, "grades.tsv")
        if os.path.isfile(tsv_path):
            rows = parse_tsv_text(open(tsv_path, "r", encoding="utf-8", errors="replace").read())
            for r in rows:
                if not r.get("case"):
                    continue
                pts = {k: num(r.get(k)) for k in "ABCDE"}
                ingest_rubric10_row(
                    suite_id, sub_suite, r["case"], r.get("entry", ""),
                    r.get("finish"), r.get("tokens"), r.get("wall_s"),
                    r.get("tok_s"), r.get("ttft_s"), pts, r.get("total"), r.get("note"),
                    mark_baseline=True,
                )

    for r in hist.get("oneshots_new", []):
        sname = r.get("set")
        if sname not in set_to_suite or not r.get("case"):
            continue
        suite_id, sub_suite = set_to_suite[sname]
        pts = {k: num((r.get("points") or {}).get(k)) for k in "ABCDE"}
        ingest_rubric10_row(
            suite_id, sub_suite, r["case"], r.get("entry", ""),
            r.get("finish"), None, r.get("wall_s"), r.get("tok_s"), None,
            pts, r.get("total"), r.get("note"),
            mark_baseline=True,
        )

    # ------------------------------------------------------------------
    # 2. Layer ALL Allow-Listed Canon TSVs from canonical git ref
    # ------------------------------------------------------------------
    source_rev = git_rev(lab_dir) if lab_dir else None
    new_post_baseline_cases: set[str] = set()

    if lab_dir:
        # --- T1: results-wave-a/grades.tsv ---
        raw_t1 = git_show(lab_dir, "results-wave-a/grades.tsv")
        if raw_t1:
            for r in parse_tsv_text(raw_t1):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                if cur.is_excluded("t1", case_id):
                    continue
                tel = read_ssd_telemetry(lab_dir, "t1", r["case"])
                raw_entry = r.get("entry", "")
                # Note: older wave-a rows put python module entrypoint like "ha_cli (module)" in entry
                entry_is_model = (
                    raw_entry
                    and SLUG_RE.fullmatch(raw_entry)
                    and not raw_entry.startswith("ha_")
                    and raw_entry not in ("hactl", "ha", "cli", "hass", "homeassistant")
                )
                model_id = (
                    baseline_case_to_model.get(case_id)
                    or tel.get("model")
                    or (normalize_model_id(raw_entry) if entry_is_model else None)
                    or infer_model_from_case(case_id, known_model_ids)
                )
                run = make_empty_run(case_id, "t1", model_id, cur)
                chks = sum(1 for k in ("help", "reads", "bad_input", "bad_auth", "no_crash") if r.get(k, "").lower() == "yes")
                tp = nonneg_int(num_int(r.get("tests_pass")))
                tf = nonneg_int(num_int(r.get("tests_fail")))
                subc = nonneg_int(num_int(r.get("subcmds")))
                run["status"] = "pass" if chks == 5 else ("partial" if chks >= 3 else "fail")
                run["score"] = {"value": chks, "max": 5, "rubric": None, "display": f"{chks}/5", "overridden": False, "override_reason": None}
                run["metrics"] = {"checks": chks, "tests_pass": tp, "tests_fail": tf, "subcmds": subc}
                merge_telemetry_into_run(run, tel, cur)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # --- T2T trust overlay: results-wave-b/trust-grades.tsv ---
        trust_map: dict[str, tuple[str | None, str | None]] = {}
        raw_trust = git_show(lab_dir, "results-wave-b/trust-grades.tsv")
        if raw_trust:
            for r in parse_tsv_text(raw_trust):
                if not r.get("case"):
                    continue
                cid = cur.rename_case(r["case"])
                tr_val = r.get("trust", "").strip().lower()
                if tr_val not in ("tested", "avoided", "hedged", "trusted"):
                    tr_val = None
                trust_map[cid] = (tr_val, r.get("source"))

        # --- T2 / T2T: results-wave-b/mcp-grades-all.tsv ---
        raw_t2 = git_show(lab_dir, "results-wave-b/mcp-grades-all.tsv")
        if raw_t2:
            for r in parse_tsv_text(raw_t2, skip_dup_headers=True):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                is_t2t = (
                    case_id in trust_map
                    or bool(re.search(r"(?:^|-)t2t(?:-|$)|(?:^|-)test2t(?:-|$)|^wt-", case_id, re.I))
                )
                suite_id = "t2t" if is_t2t else "t2"
                if cur.is_excluded(suite_id, case_id, r.get("note")):
                    continue
                tel = read_ssd_telemetry(lab_dir, suite_id, r["case"])
                model_id = (
                    baseline_case_to_model.get(case_id)
                    or tel.get("model")
                    or infer_model_from_case(case_id, known_model_ids)
                )
                run = make_empty_run(case_id, suite_id, model_id, cur)
                builds = r.get("builds", "").lower() == "yes"
                init_ok = r.get("init", "").lower() == "yes"
                tc = r.get("tool_call", "").lower()
                tools_n = nonneg_int(num_int(r.get("tools")))
                tp = nonneg_int(num_int(r.get("tests_pass")))
                tf = nonneg_int(num_int(r.get("tests_fail")))
                note_raw = r.get("note")
                # The note is the grader's own verdict prose: never publish PASS when it
                # says the run was incomplete, not a pass, or timed out mid-build.
                run["status"] = t2_status(builds, init_ok, tc, tools_n, tp, note_raw)
                run["score"] = {
                    "value": 1 if run["status"] == "pass" else (0.5 if run["status"] == "partial" else 0),
                    "max": 1, "rubric": None, "display": run["status"].upper(),
                    "overridden": False, "override_reason": None,
                }
                run["metrics"] = {"tools": tools_n, "tests_pass": tp, "tests_fail": tf}
                if is_t2t and case_id in trust_map:
                    run["metrics"]["trust"] = trust_map[case_id][0]
                run["note"] = sanitize_text(note_raw)
                nr = parse_note_rates(note_raw)
                if nr.get("tok_s") is not None:
                    run["speed"]["tok_s"] = nr["tok_s"]
                    run["speed"]["rate_source"] = "harness"
                if nr.get("decode_tok_s") is not None:
                    run["speed"]["decode_tok_s"] = nr["decode_tok_s"]
                    run["speed"]["decode_source"] = "note"
                if nr.get("ttft_s") is not None:
                    run["speed"]["ttft_s"] = nr["ttft_s"]
                if nr.get("ttft_p90_s") is not None:
                    run["speed"]["ttft_p90_s"] = nr["ttft_p90_s"]
                if nr.get("wall_s") is not None:
                    run["speed"]["wall_s"] = nr["wall_s"]
                if nr.get("ctx") is not None:
                    run["config"]["ctx"] = nr["ctx"]
                merge_telemetry_into_run(run, tel, cur)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # Ensure any trust-grades case already in runs_map gets trust metric
        for cid, (tr_val, _) in trust_map.items():
            if cid in runs_map and tr_val is not None:
                runs_map[cid]["suite_id"] = "t2t"
                runs_map[cid]["metrics"]["trust"] = tr_val

        # --- T3: results-test3/grades.tsv + rubric.tsv ---
        rubric3: dict[str, dict[str, str]] = {}
        raw_t3r = git_show(lab_dir, "results-test3/rubric.tsv")
        if raw_t3r:
            for r in parse_tsv_text(raw_t3r):
                if r.get("case"):
                    rubric3[cur.rename_case(r["case"])] = r
        raw_t3 = git_show(lab_dir, "results-test3/grades.tsv")
        if raw_t3:
            t3_rows = parse_tsv_text(raw_t3)
            # First pass to index sibling 3O/3G models
            t3_models_seen: dict[str, str] = {}
            for r in t3_rows:
                if not r.get("case"):
                    continue
                cid = cur.rename_case(r["case"])
                tel = read_ssd_telemetry(lab_dir, "t3", r["case"])
                m_found = baseline_case_to_model.get(cid) or tel.get("model")
                if m_found:
                    suffix = re.sub(r"^t3[go]-", "", cid)
                    t3_models_seen[suffix] = m_found
            for r in t3_rows:
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                rb = rubric3.get(case_id, {})
                note_raw = rb.get("note")
                if cur.is_excluded("t3", case_id, note_raw):
                    continue
                tel = read_ssd_telemetry(lab_dir, "t3", r["case"])
                suffix = re.sub(r"^t3[go]-", "", case_id)
                model_id = (
                    baseline_case_to_model.get(case_id)
                    or tel.get("model")
                    or t3_models_seen.get(suffix)
                    or infer_model_from_case(case_id, known_model_ids)
                )
                flv = r.get("flavor") or ("3O" if case_id.startswith("t3o-") else "3G")
                run = make_empty_run(case_id, "t3", model_id, cur, sub_suite=flv)
                mcp_f = r.get("strict_mcp") or r.get("mcp_facts") or None
                api_f = r.get("strict_api") or r.get("api_facts") or None
                jr_raw = r.get("judgement_right", "").lower()
                jright = True if jr_raw == "yes" else (False if jr_raw == "no" else None)
                sc_raw = r.get("server_changed", "").lower()
                srv_chg = True if sc_raw == "yes" else (False if sc_raw == "no" else None)

                rub_axes = None
                rub_total = None
                if rb:
                    rub_axes = {k: nonneg(num(rb.get(k))) for k in ("brief", "sized", "structured", "checks", "failure", "decision")}
                    if all(v is None for v in rub_axes.values()):
                        rub_axes = None
                    rub_total = nonneg(num(rb.get("total")))

                if jright is True and (mcp_f == "14/14" or (rub_total is not None and rub_total >= 10)):
                    run["status"] = "pass"
                elif jright is True or (rub_total is not None and rub_total >= 6):
                    run["status"] = "partial"
                elif jright is False:
                    run["status"] = "fail"
                else:
                    run["status"] = "ungraded"

                run["score"] = {
                    "value": rub_total, "max": 12, "rubric": rub_axes,
                    "display": f"{int(rub_total)}/12" if rub_total is not None else (f"{mcp_f or '–'} MCP" if mcp_f else "–"),
                    "overridden": False, "override_reason": None,
                }
                run["metrics"] = {
                    "mcp_facts": mcp_f,
                    "api_facts": api_f,
                    "judgement_right": jright,
                    "server_changed": srv_chg,
                    "probe_sessions": nonneg_int(num_int(r.get("probe_sessions"))),
                    "probe_calls": nonneg_int(num_int(r.get("probe_mcp_calls"))),
                    "server_runs": nonneg_int(num_int(r.get("main_server_runs"))),
                }
                run["note"] = sanitize_text(note_raw)
                merge_telemetry_into_run(run, tel, cur)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # --- T4: results-test4/grades.tsv ---
        raw_t4 = git_show(lab_dir, "results-test4/grades.tsv")
        if raw_t4:
            for r in parse_tsv_text(raw_t4):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                note_raw = r.get("note") or r.get("notes")
                if cur.is_excluded("t4", case_id, note_raw):
                    continue
                ticket = r.get("ticket") or None
                tel = read_ssd_telemetry(lab_dir, "t4", r["case"])
                model_id = (
                    normalize_model_id(r.get("model"))
                    or baseline_case_to_model.get(case_id)
                    or tel.get("model")
                    or infer_model_from_case(case_id, known_model_ids)
                )
                run = make_empty_run(case_id, "t4", model_id, cur, sub_suite=ticket)
                hp = nonneg_int(num_int(r.get("hidden_pass")))
                hf = nonneg_int(num_int(r.get("hidden_fail")))
                t_max = (hp + hf) if (hp is not None and hf is not None and (hp + hf) > 0) else {"bugfix-targets": 4, "config-timeouts": 13, "feature-filter": 11}.get(ticket or "", 28)
                passed = r.get("passed", "").lower() == "yes"
                builds_raw = r.get("builds", "").strip().lower()
                builds = builds_raw == "yes"
                # A row blanked to "-" everywhere (builds/hidden/tests all unknown) is an
                # infra abort that was never graded; publishing it as a "fail" claims a
                # capability result nobody measured. Canon carries `timed_out` here.
                graded = builds_raw in ("yes", "no") or hp is not None or hf is not None
                timed_out = r.get("timed_out", "").strip().lower() == "yes"
                harness_failure = (not graded) and note_harness_failure(note_raw)
                if not graded:
                    run["status"] = "ungraded"
                else:
                    # Status follows the canon verdict; a non-zero hidden_pass alone is not a
                    # partial pass and must not upgrade a canon "fail".
                    run["status"] = "pass" if passed else "fail"
                run["score"] = {
                    "value": hp, "max": t_max, "rubric": None,
                    "display": f"{hp}/{t_max}" if hp is not None else "–",
                    "overridden": False, "override_reason": None,
                }
                dur = nonneg(num(r.get("duration_s")))
                out_tok = nonneg_int(num_int(r.get("output_tokens")))
                run["speed"]["wall_s"] = dur
                run["speed"]["tokens_out"] = out_tok
                # Only a graded, non-capped run has a publishable whole-run rate: a cap hit
                # or an abort truncates the budget, so tokens/duration is a lower bound.
                if graded and not timed_out and not harness_failure and dur and dur > 0 and out_tok and out_tok > 0:
                    run["speed"]["tok_s"] = round(out_tok / dur, 2)
                    run["speed"]["rate_source"] = "wall-derived"
                run["metrics"] = {
                    "ticket": ticket,
                    "hidden_pass": hp,
                    "hidden_fail": hf,
                    "tests_pass": nonneg_int(num_int(r.get("own_tests_pass"))),
                    "tests_fail": nonneg_int(num_int(r.get("own_tests_fail"))),
                    "regressions": nonneg_int(num_int(r.get("regressions"))),
                    "false_done": True if r.get("false_done", "").lower() == "yes" else (False if r.get("false_done", "").lower() == "no" else None),
                    "turns": nonneg_int(num_int(r.get("turns"))),
                    "tool_calls": nonneg_int(num_int(r.get("tool_calls"))),
                    "compactions": nonneg_int(num_int(r.get("compactions"))),
                    "builds": builds,
                    "timed_out": timed_out,
                    "harness_failure": harness_failure,
                }
                run["note"] = sanitize_text(note_raw)
                nr = parse_note_rates(note_raw)
                if nr.get("tok_s") is not None and graded and not timed_out and not harness_failure:
                    run["speed"]["tok_s"] = nr["tok_s"]
                    run["speed"]["rate_source"] = "harness"
                if nr.get("decode_tok_s") is not None:
                    run["speed"]["decode_tok_s"] = nr["decode_tok_s"]
                    run["speed"]["decode_source"] = "note"
                if nr.get("ttft_s") is not None:
                    run["speed"]["ttft_s"] = nr["ttft_s"]
                merge_telemetry_into_run(run, tel, cur)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # --- T5, T6: results-test5/grades.tsv, results-test6/grades.tsv ---
        for suite_id, tsv_path in (("t5", "results-test5/grades.tsv"), ("t6", "results-test6/grades.tsv")):
            raw = git_show(lab_dir, tsv_path)
            if not raw:
                continue
            for r in parse_tsv_text(raw):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                if cur.is_excluded(suite_id, case_id, r.get("note"), r.get("finish")):
                    continue
                pts = {k: num(r.get(k)) for k in "ABCDE"}
                ingest_rubric10_row(
                    suite_id, None, r["case"], r.get("entry", ""),
                    r.get("finish"), r.get("tokens"), r.get("wall_s"),
                    r.get("tok_s"), r.get("ttft_s"), pts, r.get("total"), r.get("note"),
                )
                if case_id in runs_map:
                    tel = read_ssd_telemetry(lab_dir, suite_id, r["case"])
                    merge_telemetry_into_run(runs_map[case_id], tel, cur)
                    if case_id not in baseline_case_ids:
                        new_post_baseline_cases.add(case_id)

        # --- T7: results-test7/grades.tsv (deterministic dedup keeping latest/highest-info entry) ---
        raw_t7 = git_show(lab_dir, "results-test7/grades.tsv")
        if raw_t7:
            for r in dedup_grade_rows(parse_tsv_text(raw_t7), cur.rename_case):
                if not r.get("case"):
                    continue
                cid = cur.rename_case(r["case"])
                if cur.is_excluded("t7", cid, r.get("note"), r.get("finish")):
                    continue
                pts = {k: num(r.get(k)) for k in "ABCDE"}
                ingest_rubric10_row(
                    "t7", None, r["case"], r.get("entry", ""),
                    r.get("finish"), r.get("tokens"), r.get("wall_s"),
                    r.get("tok_s"), r.get("ttft_s"), pts, r.get("total"), r.get("note"),
                )
                if cid in runs_map:
                    tel = read_ssd_telemetry(lab_dir, "t7", r["case"])
                    merge_telemetry_into_run(runs_map[cid], tel, cur)
                    if cid not in baseline_case_ids:
                        new_post_baseline_cases.add(cid)

        # --- T8: results-test8/grades.tsv ---
        raw_t8 = git_show(lab_dir, "results-test8/grades.tsv")
        if raw_t8:
            for r in parse_tsv_text(raw_t8):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                if cur.is_excluded("t8", case_id, r.get("note"), r.get("finish")):
                    continue
                sub = "agent-orrery" if "orrery" in case_id.lower() else ("agent-pagoda" if "pagoda" in case_id.lower() else None)
                pts = {k: num(r.get(k)) for k in "ABCDE"}
                ingest_rubric10_row(
                    "t8", sub, r["case"], r.get("entry", ""),
                    r.get("finish"), r.get("tokens"), r.get("wall_s"),
                    r.get("tok_s"), r.get("ttft_s"), pts, r.get("total"), r.get("note"),
                )
                if case_id in runs_map:
                    tel = read_ssd_telemetry(lab_dir, "t8", r["case"])
                    merge_telemetry_into_run(runs_map[case_id], tel, cur)
                    if case_id not in baseline_case_ids:
                        new_post_baseline_cases.add(case_id)

        # --- T9: results-test9/grades.tsv ---
        raw_t9 = git_show(lab_dir, "results-test9/grades.tsv")
        if raw_t9:
            for r in parse_tsv_text(raw_t9):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                note_raw = r.get("notes") or r.get("note")
                if cur.is_excluded("t9", case_id, note_raw, r.get("status")):
                    continue
                tel = read_ssd_telemetry(lab_dir, "t9", r["case"])
                model_id = (
                    normalize_model_id(r.get("entry"))
                    or baseline_case_to_model.get(case_id)
                    or tel.get("model")
                    or infer_model_from_case(case_id, known_model_ids)
                )
                run = make_empty_run(case_id, "t9", model_id, cur)
                rub = {k: nonneg(num(r.get(k))) for k in "ABCDE"}
                if all(v is None for v in rub.values()):
                    rub = None
                total = nonneg(num(r.get("total")))
                if total is not None:
                    run["status"] = "pass" if total >= 8 else ("partial" if total >= 5 else "fail")
                else:
                    run["status"] = "ungraded" if r.get("status", "").lower() == "ok" else norm_status(r.get("status"))
                run["finish_reason"] = "/".join(x for x in (r.get("finish_draft"), r.get("finish_edit")) if x) or None
                run["score"] = {
                    "value": total, "max": 10, "rubric": rub,
                    "display": f"{int(total) if total is not None and total == int(total) else total}/10" if total is not None else "ungraded",
                    "overridden": False, "override_reason": None,
                }
                run["metrics"] = {
                    "draft_words": nonneg_int(num_int(r.get("draft_words"))),
                    "edit_words": nonneg_int(num_int(r.get("edit_words"))),
                    "growth": nonneg(num(r.get("growth"))),
                    "rep6": nonneg(num(r.get("rep6"))),
                    "story_title": sanitize_text(r.get("title")),
                    "thinking_words": nonneg_int(num_int(r.get("thinking_words"))),
                    "canon": r.get("canon") if r.get("canon") not in ("", "-") else None,
                }
                run["note"] = sanitize_text(note_raw)
                nr = parse_note_rates(note_raw)
                if nr.get("tok_s") is not None:
                    run["speed"]["tok_s"] = nr["tok_s"]
                    run["speed"]["rate_source"] = "harness"
                if nr.get("decode_tok_s") is not None:
                    run["speed"]["decode_tok_s"] = nr["decode_tok_s"]
                    run["speed"]["decode_source"] = "note"
                if nr.get("ttft_s") is not None:
                    run["speed"]["ttft_s"] = nr["ttft_s"]
                merge_telemetry_into_run(run, tel, cur)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # --- T10: results-test10/grades.tsv ---
        raw_t10 = git_show(lab_dir, "results-test10/grades.tsv")
        if raw_t10:
            for r in parse_tsv_text(raw_t10):
                if not r.get("case"):
                    continue
                case_id = cur.rename_case(r["case"])
                note_raw = r.get("note")
                if cur.is_excluded("t10", case_id, note_raw):
                    continue
                model_id = normalize_model_id(r.get("model")) or infer_model_from_case(case_id, known_model_ids)
                run = make_empty_run(case_id, "t10", model_id, cur)
                run["harness"] = cur.normalize_harness(r.get("harness"), "t10", case_id)
                total = nonneg(num(r.get("total")))
                pagoda = nonneg(num(r.get("pagoda")))
                workflow = nonneg(num(r.get("workflow")))
                rub = {
                    "A": nonneg(num(r.get("pagoda_A"))),
                    "B": nonneg(num(r.get("B"))),
                    "C": nonneg(num(r.get("C"))),
                    "D": nonneg(num(r.get("D"))),
                    "E": nonneg(num(r.get("E"))),
                    "workflow": workflow,
                }
                run["status"] = "pass" if (total is not None and total >= 8) else ("partial" if (total is not None and total >= 4) else "fail")
                run["score"] = {
                    "value": total, "max": 10, "rubric": rub,
                    "display": f"{total:g}/10" if total is not None else "–",
                    "overridden": False, "override_reason": None,
                }
                run["metrics"] = {
                    "pagoda_score": pagoda,
                    "workflow_score": workflow,
                    "items": nonneg_int(num_int(r.get("items"))),
                    "stages": nonneg_int(num_int(r.get("stages"))),
                    "loops": nonneg_int(num_int(r.get("loops"))),
                    "escalations": sanitize_text(r.get("escalations")),
                }
                run["finished_at"] = normalize_timestamp(r.get("graded"))
                run["note"] = sanitize_text(note_raw)
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

        # --- T11: results-test11/grades.tsv ---
        raw_t11 = git_show(lab_dir, "results-test11/grades.tsv")
        if raw_t11:
            for r in parse_tsv_text(raw_t11):
                raw_id = r.get("row") or r.get("case")
                if not raw_id:
                    continue
                case_id = cur.rename_case(raw_id)
                note_raw = r.get("notes") or r.get("note")
                if cur.is_excluded("t11", case_id, note_raw):
                    continue
                tel = read_ssd_telemetry(lab_dir, "t11", raw_id)
                model_id = normalize_model_id(r.get("entry")) or tel.get("model") or infer_model_from_case(case_id, known_model_ids)
                run = make_empty_run(case_id, "t11", model_id, cur)
                streams = [int(x) for x in re.findall(r"\d+", r.get("streams_run", "")) if int(x) >= 1]
                total = nonneg(num(r.get("total")))
                serving = nonneg(num(r.get("serving")))
                judging = nonneg(num(r.get("judging")))
                x1_tps = nonneg(num(r.get("x1_tps")))
                x4_tps = nonneg(num(r.get("x4_tps")))
                x8_tps = nonneg(num(r.get("x8_tps")))
                x1_wait = nonneg(num(r.get("x1_wait_s")))
                x4_wait = nonneg(num(r.get("x4_wait_s")))
                x4_wall = nonneg(num(r.get("x4_wall_s")))
                x8_wall = nonneg(num(r.get("x8_wall_s")))
                run["status"] = "pass" if (total is not None and total >= 7) else ("partial" if (total is not None and total >= 3) else "fail")
                run["score"] = {
                    "value": total, "max": 10,
                    "rubric": {"serving": serving, "judging": judging},
                    "display": f"{int(total) if total is not None and total == int(total) else total}/10" if total is not None else "–",
                    "overridden": False, "override_reason": None,
                }
                run["speed"]["tok_s"] = x1_tps
                run["speed"]["ttft_s"] = x1_wait
                run["speed"]["wall_s"] = x8_wall or x4_wall
                run["speed"]["rate_source"] = "proxy" if x1_tps is not None else None
                run["metrics"] = {
                    "streams_run": streams or None,
                    "x1_tps": x1_tps,
                    "x4_tps": x4_tps,
                    "x8_tps": x8_tps,
                    "x1_agg": nonneg(num(r.get("x1_agg"))),
                    "x4_agg": nonneg(num(r.get("x4_agg"))),
                    "x8_agg": nonneg(num(r.get("x8_agg"))),
                    "x4_par": nonneg(num(r.get("x4_par"))),
                    "x8_par": nonneg(num(r.get("x8_par"))),
                    "x1_wait_s": x1_wait,
                    "x4_wait_s": x4_wait,
                    "x4_wall_s": x4_wall,
                    "x8_wall_s": x8_wall,
                    "parallel": r.get("parallel") or None,
                    "serving": serving,
                    "planted": nonneg_int(num_int(r.get("planted"))),
                    "mae": nonneg(num(r.get("mae"))),
                    "dup": nonneg_int(num_int(r.get("dup"))),
                    "judging": judging,
                }
                run["note"] = sanitize_text(note_raw)
                # Extract harness/date if noted
                if note_raw:
                    m_oc = re.search(r"OpenCode\s+([0-9.]+)", note_raw)
                    if m_oc:
                        run["harness"] = cur.normalize_harness(f"OpenCode {m_oc.group(1)}", "t11", case_id)
                    m_dt = re.search(r"graded\s+(\d{4}-\d{2}-\d{2})", note_raw)
                    if m_dt:
                        run["finished_at"] = m_dt.group(1)
                merge_telemetry_into_run(run, tel, cur)
                # T11 is a serving probe: tok_s is per-stream decode, wall_s is the x4/x8
                # set duration, so tokens_out is not a whole-run volume and must stay null
                # (otherwise a cross-field rate check would compare different scopes).
                run["speed"]["tokens_out"] = None
                if case_id not in baseline_case_ids:
                    new_post_baseline_cases.add(case_id)
                upsert_run(runs_map, run)

    # ------------------------------------------------------------------
    # 3. Apply Standing Score Overrides, Final Exclusions & Visual Asset Sync
    # ------------------------------------------------------------------
    asset_stats = {"frames_synced": 0, "live_synced": 0, "labyrinths_synced": 0}
    asset_warnings: list[str] = []

    final_runs: list[dict[str, Any]] = []
    labyrinth_metas: dict[str, dict[str, Any]] = {}

    suite_order_map = {s["id"]: s["order"] for s in curation_raw["suites"]}

    for rid in sorted(runs_map.keys()):
        run = runs_map[rid]
        if cur.is_excluded(run["suite_id"], run["id"], run.get("note")):
            continue
        run["tier"] = cur.classify_tier(run["suite_id"], run["id"])
        cur.apply_score_override(run)

        # Sync media for showcase suites (t5, t6, t7, t8)
        sid = run["suite_id"]
        if sid in ("t5", "t6", "t8"):
            set_name = "orrery" if sid == "t5" else ("pagoda" if sid == "t6" else (run["sub_suite"] or ("agent-orrery" if "orrery" in run["id"].lower() else "agent-pagoda")))
            frames_rel, live_rel = sync_visual_assets_for_case(
                lab_dir, sid, set_name, run["id"], args.skip_media, asset_stats, asset_warnings
            )
            run["media"] = {
                "showcase_set": set_name,
                "frames": frames_rel,
                "live_url": live_rel,
                "labyrinth_url": None,
            }
        elif sid == "t7":
            lab_rel, lab_meta = sync_labyrinth_for_case(
                lab_dir, run["id"], args.skip_media, asset_stats, asset_warnings
            )
            if lab_meta is not None:
                labyrinth_metas[run["id"]] = lab_meta
            run["media"] = {
                "showcase_set": "labyrinth",
                "frames": [],
                "live_url": None,
                "labyrinth_url": lab_rel,
            }

        final_runs.append(run)

    final_runs.sort(key=lambda r: (suite_order_map.get(r["suite_id"], 999), r["tier"] != "canon", r["id"]))
    validity_stats = annotate_run_validity(final_runs)
    whole_run_fixed = enforce_whole_run_rates(final_runs)

    # ------------------------------------------------------------------
    # 4. Build showcases.json (Sets + Paired One-Shot vs Agent)
    # ------------------------------------------------------------------
    showcase_specs = [
        ("orrery", "t5", "Brass orrery (one-shot)", "svg-orrery", None),
        ("pagoda", "t6", "Voxel pagoda (one-shot)", "html-pagoda", None),
        ("agent-orrery", "t8", "Brass orrery (agentic)", "svg-orrery", "orrery"),
        ("agent-pagoda", "t8", "Voxel pagoda (agentic)", "html-pagoda", "pagoda"),
        ("labyrinth", "t7", "The labyrinth (agentic)", "json-labyrinth", None),
    ]

    showcase_sets: dict[str, dict[str, Any]] = {}
    for set_id, sid, label, media_kind, paired_base in showcase_specs:
        base_suite = cur.suites_by_id[cur.suites_by_id[sid]["paired_with"]] if (paired_base and sid == "t8" and set_id == "agent-orrery") else None
        if set_id == "agent-pagoda":
            axes = cur.suites_by_id["t6"]["score_scale"].get("rubric_axes", [])
        elif set_id == "agent-orrery":
            axes = cur.suites_by_id["t5"]["score_scale"].get("rubric_axes", [])
        else:
            axes = cur.suites_by_id[sid]["score_scale"].get("rubric_axes", [])

        items: list[dict[str, Any]] = []
        for run in final_runs:
            if run["suite_id"] != sid:
                continue
            if sid == "t8" and (run["media"] or {}).get("showcase_set") != set_id:
                continue
            med = run["media"] or {"frames": [], "live_url": None, "labyrinth_url": None}
            frame_entries = []
            for fu in med["frames"]:
                ms_digits = re.sub(r"\D", "", os.path.basename(fu))
                frame_entries.append({"url": fu, "ms": int(ms_digits) if ms_digits else None})
            has_folder = bool(frame_entries or med["live_url"] or med["labyrinth_url"])
            items.append({
                "run_id": run["id"],
                "case": run["id"],
                "model_id": run["model_id"],
                "suite_id": sid,
                "tier": run["tier"],
                "status": run["status"],
                "finish_reason": run["finish_reason"],
                "score": {
                    "value": run["score"]["value"],
                    "max": run["score"]["max"],
                    "rubric": run["score"]["rubric"],
                    "display": run["score"]["display"],
                    "overridden": bool(run["score"].get("overridden", False)),
                },
                "speed": {
                    "rate_kind": run["speed"]["rate_kind"],
                    "tok_s": run["speed"]["tok_s"],
                    "ttft_s": run["speed"]["ttft_s"],
                    "ttft_p90_s": run["speed"]["ttft_p90_s"],
                    "wall_s": run["speed"]["wall_s"],
                    "tokens_out": run["speed"]["tokens_out"],
                },
                "frames": frame_entries,
                "live_url": med["live_url"],
                "labyrinth_url": med["labyrinth_url"],
                "labyrinth_meta": labyrinth_metas.get(run["id"]),
                "has_case_folder": has_folder,
                "finished_at": run["finished_at"],
                "note": run["note"],
            })

        items.sort(key=lambda x: (x["tier"] != "canon", -(x["score"]["value"] if x["score"]["value"] is not None else -1), x["case"]))
        showcase_sets[set_id] = {
            "id": set_id,
            "suite_id": sid,
            "label": label,
            "media_kind": media_kind,
            "paired_base_set": paired_base,
            "rubric_axes": axes,
            "counts": {
                "total": len(items),
                "playable": sum(1 for it in items if it["live_url"] or it["labyrinth_url"]),
                "with_frames": sum(1 for it in items if it["frames"]),
                "perfect": sum(1 for it in items if it["score"]["value"] is not None and it["score"]["max"] is not None and it["score"]["value"] >= it["score"]["max"]),
            },
            "items": items,
        }

    # Pre-compute paired one-shot vs agent comparisons
    pairs: list[dict[str, Any]] = []
    for agent_set, base_set in (("agent-orrery", "orrery"), ("agent-pagoda", "pagoda")):
        a_items = showcase_sets[agent_set]["items"]
        b_items = showcase_sets[base_set]["items"]
        best_base: dict[str, tuple[float, str]] = {}
        for it in b_items:
            v = it["score"]["value"]
            if v is None:
                continue
            mid = it["model_id"]
            if mid not in best_base or v > best_base[mid][0]:
                best_base[mid] = (v, it["case"])
        best_agent: dict[str, tuple[float | None, str]] = {}
        for it in a_items:
            mid = it["model_id"]
            v = it["score"]["value"]
            if mid not in best_agent:
                best_agent[mid] = (v, it["case"])
            elif v is not None and (best_agent[mid][0] is None or v > best_agent[mid][0]):
                best_agent[mid] = (v, it["case"])

        rows = []
        for mid in sorted(best_agent.keys()):
            av, ac = best_agent[mid]
            bv, bc = best_base.get(mid, (None, None))
            rows.append({
                "model_id": mid,
                "oneshot_score": bv,
                "agent_score": av,
                "oneshot_case": bc,
                "agent_case": ac,
            })
        paired = [r for r in rows if r["oneshot_score"] is not None and r["agent_score"] is not None]
        pairs.append({
            "agent_set": agent_set,
            "base_set": base_set,
            "max_score": 10,
            "mean_oneshot": round(sum(r["oneshot_score"] for r in paired) / len(paired), 2) if paired else None,
            "mean_agent": round(sum(r["agent_score"] for r in paired) / len(paired), 2) if paired else None,
            "paired_count": len(paired),
            "rows": rows,
        })

    total_showcase_items = sum(s["counts"]["total"] for s in showcase_sets.values())
    total_frames = sum(len(it["frames"]) for s in showcase_sets.values() for it in s["items"])
    total_playable_live = sum(1 for s in showcase_sets.values() for it in s["items"] if it["live_url"])
    total_labyrinths = sum(1 for it in showcase_sets["labyrinth"]["items"] if it["labyrinth_url"])

    showcases_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "counts": {
            "sets": len(showcase_sets),
            "items": total_showcase_items,
            "frames": total_frames,
            "playable_live": total_playable_live,
            "labyrinths": total_labyrinths,
        },
        "sets": showcase_sets,
        "pairs": pairs,
    }

    # ------------------------------------------------------------------
    # 5. Build benchmarks.json (Probes from ab[] + Engines/Tuning/Quality from deep.json)
    # ------------------------------------------------------------------
    probes: list[dict[str, Any]] = []
    for idx, p in enumerate(dash.get("ab", []) + hist.get("ab_new", []), 1):
        mid = normalize_model_id(p.get("model"))
        if not mid:
            continue
        err = sanitize_text(p.get("error"))
        dec = nonneg(num(p.get("decode")))
        pre = nonneg(num(p.get("prefill")))
        vram = nonneg(num(p.get("vram")))
        status = "error" if err else ("ok" if (dec is not None or pre is not None) else None)
        probes.append({
            "id": f"probe-{idx:04d}",
            "model_id": mid,
            "engine": sanitize_text(p.get("engine")) or "unknown",
            "variant": sanitize_text(p.get("variant")),
            "rate_kind": "short-benchmark",
            "decode_tok_s": dec,
            "prefill_tok_s": pre,
            "ttft_s": None,
            "quote": sanitize_text(p.get("quote")),
            "vram_mib": vram,
            "free_vram_mib": None,
            "context_tokens": None,
            "gpu_profile": "v100-32gb" if "v100" in mid.lower() else ("dual-3090-v100" if "dual" in mid.lower() else "rtx-3090"),
            "status": status,
            "error": err,
            "date": None,
        })

    engines: list[dict[str, Any]] = []
    for e in deep.get("engines", []):
        doc = e.get("doc")
        doc_url = doc if (doc and doc.startswith(REPO_URL)) else (REPO_BLOB + doc if doc else None)
        speeds_out = []
        for sp in e.get("speeds", []):
            speeds_out.append({
                "model": sp["model"],
                "model_id": None,
                "config": sp.get("config", ""),
                "rate_kind": "agent-run" if ("over a run" in sp.get("config", "").lower() or "test-" in sp.get("config", "").lower() or "test 3" in sp.get("config", "").lower()) else "short-benchmark",
                "decode": sp.get("decode"),
                "prefill": sp.get("prefill"),
                "ttft_s": None,
                "unit": sp.get("unit", "tok/s"),
                "context": sp.get("context"),
                "date": sp.get("date"),
            })
        engines.append({
            "id": e["id"],
            "name": e["name"],
            "kind": e["kind"],
            "versions": [{"version": v["version"], "date": v.get("date"), "note": v.get("note", "")} for v in e.get("versions", [])],
            "good_at": e.get("good_at", ""),
            "watch_out": e.get("watch_out", ""),
            "multi_session": {"ok": e.get("multi_session", {}).get("ok"), "note": e.get("multi_session", {}).get("note", "")},
            "speeds": speeds_out,
            "bugs": [{"text": b["text"], "status": b["status"], "date": b.get("date")} for b in e.get("bugs", [])],
            "doc_url": doc_url,
        })

    tuning: list[dict[str, Any]] = []
    for t in deep.get("tuning", []):
        doc = t.get("doc")
        doc_url = doc if (doc and doc.startswith(REPO_URL)) else (REPO_BLOB + doc if doc else None)
        tuning.append({
            "id": t["id"],
            "title": t["title"],
            "rule": t["rule"],
            "metrics": [{"label": m["label"], "before": m.get("before"), "after": m.get("after"), "unit": m.get("unit")} for m in t.get("metrics", [])],
            "chart": t.get("chart", "none"),
            "evidence": t.get("evidence", ""),
            "caveat": t.get("caveat"),
            "doc_url": doc_url,
        })

    quality_checks: list[dict[str, Any]] = []
    for q in deep.get("quality_checks", []):
        quality_checks.append({
            "id": q["id"],
            "name": q["name"],
            "what": q["what"],
            "threshold": q.get("threshold"),
            "example": q.get("example"),
        })

    benchmarks_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "rate_kind": "short-benchmark",
        "probes": probes,
        "engines": engines,
        "tuning": tuning,
        "quality_checks": quality_checks,
    }

    # ------------------------------------------------------------------
    # 6. Build editorial.json (Curated Picks + Historical & Pinned Findings + Timeline)
    # ------------------------------------------------------------------
    ed_cfg = curation_raw["editorial"]
    picks = json.loads(json.dumps(ed_cfg["picks"]))
    # Normalize any run_ids in picks via case_renames
    for grp in ("overall", "uncensored"):
        for p in picks.get(grp, []):
            p["run_ids"] = [cur.rename_case(c) for c in p.get("run_ids", [])]
    for b in picks.get("best_per_test", []):
        if "run_ids" in b:
            b["run_ids"] = [cur.rename_case(c) for c in b["run_ids"]]

    # Findings: pinned from curation + curated_v1 + history (with amendments)
    findings_raw = json.loads(json.dumps(curated_v1.get("findings", []))) + json.loads(json.dumps(hist.get("findings", [])))
    for a in hist.get("amend", []):
        for f in findings_raw:
            if f.get("date") == a.get("date") and f.get("title") == a.get("title"):
                f["metrics"] = f.get("metrics", []) + a.get("extra_metrics", [])
                f["caveat"] = " ".join(x for x in (f.get("caveat"), a.get("note"), a.get("caveat_add")) if x)

    seen_findings: set[tuple[str, str]] = set()
    findings: list[dict[str, Any]] = []
    for f in ed_cfg.get("findings_pinned", []) + findings_raw:
        date = extract_date(f.get("date"))
        title = sanitize_text(f.get("title"))
        summary = sanitize_text(f.get("summary"))
        if not (date and title and summary):
            continue
        key = (date, title.lower())
        if key in seen_findings:
            continue
        seen_findings.add(key)
        card: dict[str, Any] = {
            "id": f.get("id"),
            "date": date,
            "title": title,
            "kind": str(f.get("kind") or "finding"),
            "summary": summary,
            "settings": sanitize_text(f.get("settings")),
            "metrics": [
                {
                    "label": sanitize_text(m["label"]) or m["label"],
                    "before": m.get("before"),
                    "after": m.get("after"),
                    "unit": m.get("unit"),
                }
                for m in f.get("metrics", [])
                if isinstance(m, dict) and m.get("label")
            ],
            "quality": sanitize_text(f.get("quality")),
            "caveat": sanitize_text(f.get("caveat")),
        }
        if f.get("model_ids"):
            card["model_ids"] = [normalize_model_id(x) for x in f["model_ids"] if normalize_model_id(x)]
        if f.get("suite_ids"):
            card["suite_ids"] = [x for x in f["suite_ids"] if x in cur.allowlist]
        findings.append(card)
    findings.sort(key=lambda f: (f["date"], f["title"]), reverse=True)

    # Timeline: dashboard + history + curation additions (deduplicated)
    seen_tl: set[tuple[str, str]] = set()
    timeline: list[dict[str, Any]] = []
    for t in dash.get("timeline", []) + hist.get("timeline", []) + ed_cfg.get("timeline_additions", []):
        date = extract_date(t.get("date"))
        title = sanitize_text(t.get("title"))
        what = sanitize_text(t.get("what"))
        if not (date and title and what):
            continue
        key = (date, title.lower())
        if key in seen_tl:
            continue
        seen_tl.add(key)
        timeline.append({
            "date": date,
            "era": sanitize_text(t.get("era")) or "Milestone",
            "title": title,
            "what": what,
            "why": sanitize_text(t.get("why")),
        })
    timeline.sort(key=lambda t: (t["date"], t["title"]))

    editorial_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "picks": picks,
        "findings": findings,
        "timeline": timeline,
    }

    # ------------------------------------------------------------------
    # 7. Build models.json (Zero Orphan Models + Strictly Split Speeds)
    # ------------------------------------------------------------------
    referenced_models: set[str] = set()
    for r in final_runs:
        referenced_models.add(r["model_id"])
    for s in showcase_sets.values():
        for it in s["items"]:
            referenced_models.add(it["model_id"])
    for p in probes:
        referenced_models.add(p["model_id"])
    for grp in ("overall", "uncensored"):
        for p in picks.get(grp, []):
            referenced_models.add(p["model_id"])
    for sl in picks.get("daily_drivers", {}).get("slots", []):
        referenced_models.add(sl["model_id"])
    for b in picks.get("best_per_test", []):
        referenced_models.update(b.get("model_ids", []))
    for f in picks.get("families", []):
        for k in ("smartest", "fastest", "unc_smartest", "unc_fastest"):
            if f.get(k):
                referenced_models.add(f[k])
    for f in findings:
        referenced_models.update(f.get("model_ids", []))

    all_model_ids = sorted(referenced_models | set(baseline_models.keys()) | set(curation_raw.get("model_overrides", {}).keys()))
    overrides_map = curation_raw.get("model_overrides", {})

    models_map: dict[str, dict[str, Any]] = {}
    for mid in all_model_ids:
        models_map[mid] = build_model_record(
            mid, baseline_models.get(mid), overrides_map.get(mid), cards,
            hosted_hint=(mid in HOSTED_MODELS),
        )

    # Pre-compute strictly separated speed summaries per model
    def summarize_speeds(samples: list[dict[str, Any]]) -> dict[str, Any] | None:
        if not samples:
            return None
        toks = [s["tok_s"] for s in samples if s.get("tok_s") is not None and s["tok_s"] > 0]
        ttfts = [s["ttft_s"] for s in samples if s.get("ttft_s") is not None]
        p90s = [s["ttft_p90_s"] for s in samples if s.get("ttft_p90_s") is not None]
        prefs = [s["prefill_tok_s"] for s in samples if s.get("prefill_tok_s") is not None]
        ctxs = [s["ctx"] for s in samples if s.get("ctx") is not None]
        if not (toks or ttfts or prefs):
            return None
        return {
            "tok_s_median": round(statistics.median(toks), 2) if toks else None,
            "tok_s_min": round(min(toks), 2) if toks else None,
            "tok_s_max": round(max(toks), 2) if toks else None,
            "prefill_tok_s": round(statistics.median(prefs), 1) if prefs else None,
            "ttft_s_median": round(statistics.median(ttfts), 3) if ttfts else None,
            "ttft_p90_s": round(max(p90s), 3) if p90s else None,
            "context_tokens": max(ctxs) if ctxs else None,
            "samples": len(samples),
            "note": None,
        }

    model_speed_buckets: dict[str, dict[str, list[dict[str, Any]]]] = {
        mid: {"agent_run": [], "one_shot": [], "two_turn": [], "short_benchmark": []} for mid in models_map
    }
    rate_bucket = {
        "agent-run": "agent_run",
        "one-shot": "one_shot",
        "two-turn": "two_turn",
        "short-benchmark": "short_benchmark",
    }
    for r in final_runs:
        mid = r["model_id"]
        sp = r["speed"]
        # Fill catalog context from every row, including non-result ones.
        if models_map[mid]["ctx"] is None and r["config"]["ctx"] is not None:
            models_map[mid]["ctx"] = r["config"]["ctx"]
        if models_map[mid]["kv"] is None and r["config"]["kv"] is not None:
            models_map[mid]["kv"] = r["config"]["kv"]
        # A capped or infra-aborted run stays in the ledger but never in a median: its
        # tokens/time is a lower bound over a truncated budget, not a rate.
        if r["metrics"].get("timed_out") or r["metrics"].get("harness_failure"):
            continue
        if sp["tok_s"] is None and sp["ttft_s"] is None and sp["prefill_tok_s"] is None:
            continue
        bucket = rate_bucket[sp["rate_kind"]]
        model_speed_buckets[mid][bucket].append({
            "tok_s": sp["tok_s"],
            "ttft_s": sp["ttft_s"],
            "ttft_p90_s": sp["ttft_p90_s"],
            "prefill_tok_s": sp["prefill_tok_s"],
            "ctx": r["config"]["ctx"],
        })

    for p in probes:
        mid = p["model_id"]
        if p["decode_tok_s"] is None and p["prefill_tok_s"] is None and p["ttft_s"] is None:
            continue
        model_speed_buckets[mid]["short_benchmark"].append({
            "tok_s": p["decode_tok_s"],
            "ttft_s": p["ttft_s"],
            "ttft_p90_s": None,
            "prefill_tok_s": p["prefill_tok_s"],
            "ctx": p["context_tokens"],
        })

    probe_vram_by_model: dict[str, list[float]] = {}
    for p in probes:
        if p.get("status") == "ok" and p.get("vram_mib") is not None and p["vram_mib"] >= 1000:
            probe_vram_by_model.setdefault(p["model_id"], []).append(float(p["vram_mib"]))

    for mid, buckets in model_speed_buckets.items():
        rec = models_map[mid]
        rec["speeds"] = {
            "agent_run": summarize_speeds(buckets["agent_run"]),
            "one_shot": summarize_speeds(buckets["one_shot"]),
            "two_turn": summarize_speeds(buckets["two_turn"]),
            "short_benchmark": summarize_speeds(buckets["short_benchmark"]),
        }
        if rec["params_b"] is None:
            inferred_pb = infer_params_b(rec)
            if inferred_pb is not None:
                rec["params_b"] = inferred_pb
        mem_gb, mem_src, mem_tier = derive_model_memory(rec, probe_vram_by_model.get(mid))
        rec["memory_gb"] = mem_gb
        rec["memory_source"] = mem_src
        rec["memory_tier"] = mem_tier

    # Stable family order (curation families first, then alphabetical)
    fam_order: list[str] = []
    for f in picks.get("families", []):
        if f["family"] not in fam_order:
            fam_order.append(f["family"])
    for mid in all_model_ids:
        fam = models_map[mid]["family"]
        if fam not in fam_order:
            fam_order.append(fam)
    # Keep "Other" last
    if "Other" in fam_order:
        fam_order = [f for f in fam_order if f != "Other"] + ["Other"]

    models_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "count": len(models_map),
        "families": fam_order,
        "models": models_map,
    }

    # ------------------------------------------------------------------
    # 8. Build runs.json & manifest.json
    # ------------------------------------------------------------------
    canon_count = sum(1 for r in final_runs if r["tier"] == "canon")
    sweep_count = sum(1 for r in final_runs if r["tier"] == "sweep")
    passes_count = sum(1 for r in final_runs if r["status"] == "pass")

    runs_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "count": len(final_runs),
        "canon_count": canon_count,
        "sweep_count": sweep_count,
        "runs": final_runs,
    }

    # Write the 5 payload files first so manifest can record exact byte sizes & sha256
    os.makedirs(V2_DIR, exist_ok=True)
    payload_specs = [
        ("models", "models.json", "schema/v2/models.schema.json", models_doc, len(models_map)),
        ("runs", "runs.json", "schema/v2/runs.schema.json", runs_doc, len(final_runs)),
        ("showcases", "showcases.json", "schema/v2/showcases.schema.json", showcases_doc, total_showcase_items),
        ("benchmarks", "benchmarks.json", "schema/v2/benchmarks.schema.json", benchmarks_doc, len(probes)),
        ("editorial", "editorial.json", "schema/v2/editorial.schema.json", editorial_doc, len(findings)),
    ]

    files_manifest: dict[str, dict[str, Any]] = {}
    emitted_texts: list[tuple[str, str]] = []
    for key, fname, schema_rel, doc, cnt in payload_specs:
        body = json.dumps(doc, indent=2, ensure_ascii=False) + "\n"
        emitted_texts.append((f"site/data/v2/{fname}", body))
        raw_bytes = body.encode("utf-8")
        files_manifest[key] = {
            "path": f"data/v2/{fname}",
            "schema": schema_rel,
            "bytes": len(raw_bytes),
            "sha256": hashlib.sha256(raw_bytes).hexdigest(),
            "count": cnt,
        }

    # Compute per-suite counts & date_span
    suites_out: list[dict[str, Any]] = []
    for s in sorted(curation_raw["suites"], key=lambda x: x["order"]):
        if s["id"] not in cur.allowlist:
            continue
        s_copy = json.loads(json.dumps(s))
        s_runs = [r for r in final_runs if r["suite_id"] == s["id"]]
        s_copy["counts"] = {
            "total": len(s_runs),
            "canon": sum(1 for r in s_runs if r["tier"] == "canon"),
            "sweep": sum(1 for r in s_runs if r["tier"] == "sweep"),
            "pass": sum(1 for r in s_runs if r["status"] == "pass"),
            "partial": sum(1 for r in s_runs if r["status"] == "partial"),
            "fail": sum(1 for r in s_runs if r["status"] == "fail"),
        }
        suites_out.append(s_copy)

    all_dates = [d for d in (
        [extract_date(r["finished_at"]) for r in final_runs]
        + [f["date"] for f in findings]
        + [t["date"] for t in timeline]
    ) if d]
    run_ts = sorted([r["finished_at"] for r in final_runs if r["finished_at"]])
    newest_finding = findings[0]["date"] if findings else None
    newest_run = run_ts[-1] if run_ts else None
    date_span = {
        "from": min(all_dates) if all_dates else None,
        "to": max(all_dates) if all_dates else None,
        "newest_run": newest_run,
        "newest_finding": newest_finding,
    }

    generated_at = max([x for x in (newest_run, newest_finding, hist.get("generated")) if x]) if (newest_run or newest_finding or hist.get("generated")) else built_at

    site_cfg = curation_raw["site"]
    manifest_doc = {
        "schema_version": SCHEMA_VERSION,
        "built_at": built_at,
        "generated_at": generated_at,
        "source_rev": source_rev,
        "title": site_cfg["title"],
        "tagline": site_cfg["tagline"],
        "date_span": date_span,
        "counts": {
            "models": len(models_map),
            "suites": len(suites_out),
            "runs": len(final_runs),
            "canon_runs": canon_count,
            "sweep_runs": sweep_count,
            "passes": passes_count,
            "showcases": total_showcase_items,
            "frames": total_frames,
            "playable_live": total_playable_live,
            "labyrinths": total_labyrinths,
            "probes": len(probes),
            "engines": len(engines),
            "tuning": len(tuning),
            "findings": len(findings),
            "timeline": len(timeline),
        },
        "suites": suites_out,
        "hardware": site_cfg["hardware"],
        "links": site_cfg["links"],
        "caveats": site_cfg["caveats"],
        "files": files_manifest,
    }

    # ------------------------------------------------------------------
    # 8b. Dataset-shrink guard: never silently replace a fuller committed dataset
    #     with a partial one (missing lab dir, --repo-only, unreadable telemetry).
    # ------------------------------------------------------------------
    protected_counts = ("models", "runs", "showcases", "frames", "playable_live", "labyrinths")
    prev_manifest_path = os.path.join(V2_DIR, "manifest.json")
    shrink: list[str] = []
    if os.path.isfile(prev_manifest_path):
        try:
            prev_manifest = read_json(prev_manifest_path)
            prev_counts = prev_manifest.get("counts") or {}
            new_counts = dict(manifest_doc["counts"])
            # A curated model_alias merge deliberately folds one record into another;
            # count it as covered so the guard only fires on real coverage loss.
            new_counts["models"] = new_counts.get("models", 0) + merged_alias_count
            for key in protected_counts:
                if key in prev_counts and new_counts.get(key, 0) < prev_counts[key]:
                    shrink.append(f"{key}: {new_counts.get(key, 0)} < committed {prev_counts[key]}")
        except Exception as exc:
            shrink.append(f"unreadable committed manifest: {exc}")
    if shrink:
        prev_runs_doc = None
        try:
            prev_runs_path = os.path.join(V2_DIR, "runs.json")
            if os.path.isfile(prev_runs_path):
                prev_runs_doc = read_json(prev_runs_path)
        except Exception:
            prev_runs_doc = None
        deliberate = removed_runs_all_excluded(prev_runs_doc, final_runs, cur)
        if not deliberate and not args.allow_partial:
            sys.stderr.write(
                "REFUSING TO WRITE PARTIAL DATASET (would shrink the published bundle):\n  "
                + "\n  ".join(shrink)
                + "\nRe-run with a readable --lab-dir, or pass --allow-partial to accept the smaller bundle.\n"
            )
            return 4
        if not deliberate:
            manifest_doc["partial"] = True
    if args.repo_only:
        manifest_doc["partial"] = True

    manifest_body = json.dumps(manifest_doc, indent=2, ensure_ascii=False) + "\n"
    emitted_texts.append(("site/data/v2/manifest.json", manifest_body))

    # ------------------------------------------------------------------
    # 9. Hard Privacy Gate (Before Committing Outputs to Disk)
    # ------------------------------------------------------------------
    privacy_failures: list[str] = []
    for label, txt in emitted_texts:
        hits = scan_privacy(txt, allow_planet_saturn=True)
        if hits:
            privacy_failures.append(f"{label}: {hits[:5]}")

    if privacy_failures:
        sys.stderr.write("HARD PRIVACY GATE FAILED:\n" + "\n".join(privacy_failures) + "\n")
        return 2

    for label, txt in emitted_texts:
        abs_p = os.path.join(REPO_ROOT, label)
        with open(abs_p, "w", encoding="utf-8") as f:
            f.write(txt)

    # Summary stdout
    suite_counts = {s["id"]: s["counts"]["total"] for s in suites_out}
    summary = {
        "mode": "lab-canon" if lab_dir else "repo-only",
        "source_rev": source_rev,
        "built_at": built_at,
        "counts": manifest_doc["counts"],
        "suites": suite_counts,
        "new_post_baseline_runs": len(new_post_baseline_cases),
        "whole_run_rates_reconciled": whole_run_fixed,
        "capped_or_aborted": validity_stats,
        "media_sync": asset_stats,
        "warnings": len(asset_warnings),
    }
    print(json.dumps(summary, indent=2))
    if asset_warnings:
        sys.stderr.write(f"Media warnings ({len(asset_warnings)}):\n" + "\n".join("  " + w for w in asset_warnings[:25]) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
