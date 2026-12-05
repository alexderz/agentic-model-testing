#!/usr/bin/env python3
"""Regression guard: every case id present in the v1 legacy datasets must still be
represented in the v2 bundle (as a run, unless curation explicitly excludes it).

Run: python3 site/tools/check_v1_superset.py
"""

from __future__ import annotations

import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


sc = load("sync_canon", os.path.join(HERE, "sync_canon.py"))


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


curation_path = os.path.join(REPO, "data-src", "curation.json")
curation = read_json(curation_path)
cur = sc.CurationEngine(curation)
dash = read_json(os.path.join(REPO, "reports", "dashboard", "data.json"))
hist = read_json(sc.repo_data_file("history.json"))
v2 = read_json(os.path.join(REPO, "site", "data", "v2", "runs.json"))
v2_ids = {r["id"] for r in v2["runs"]}

v1_cases: dict[str, str] = {}
for r in dash.get("runs", []) + dash.get("test3", []) + hist.get("runs_new", []) + hist.get("test3_new", []):
    if r.get("case"):
        v1_cases[str(r["case"])] = "baseline"
for set_name in ("orrery", "pagoda", "labyrinth", "agent-orrery", "agent-pagoda"):
    tsv = os.path.join(REPO, "oneshots", set_name, "grades.tsv")
    if not os.path.isfile(tsv):
        continue
    for row in sc.parse_tsv_text(open(tsv, encoding="utf-8", errors="replace").read()):
        if row.get("case"):
            v1_cases[str(row["case"])] = f"oneshots/{set_name}"

missing: list[str] = []
excluded = 0
for raw in sorted(v1_cases):
    cid = cur.rename_case(raw)
    if cid in v2_ids:
        continue
    if cur.is_excluded(*(("t2", cid) if cid.startswith("t2") else ("t7", cid))):
        excluded += 1
        continue
    missing.append(f"{raw} -> {cid} ({v1_cases[raw]})")

print(f"v1 case ids: {len(v1_cases)}")
print(f"present in v2 (post-rename): {len(v1_cases) - len(missing) - excluded}")
print(f"intentionally excluded by curation: {excluded}")
print(f"missing: {len(missing)}")
for m in missing[:20]:
    print("  MISSING", m)
sys.exit(1 if missing else 0)
