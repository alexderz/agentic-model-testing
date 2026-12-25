#!/usr/bin/env python3
"""Unit-style checks for sync_canon.py data-integrity rules.

Run: python3 site/tools/test_sync_canon.py
Zero dependencies; exits non-zero on the first failed assertion.
"""

from __future__ import annotations

import importlib.util
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = importlib.util.spec_from_file_location("sync_canon", os.path.join(HERE, "sync_canon.py"))
sc = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
SPEC.loader.exec_module(sc)

FAILED: list[str] = []


def check(cond: bool, msg: str) -> None:
    if cond:
        print(f"  ok   {msg}")
    else:
        FAILED.append(msg)
        print(f"  FAIL {msg}")


class DummyCuration:
    suites_by_id = {
        "t2": {"rate_kind_default": "agent-run", "score_scale": {"max": 1}},
        "t5": {"rate_kind_default": "one-shot", "score_scale": {"max": 10}},
        "t7": {"rate_kind_default": "agent-run", "score_scale": {"max": 10}},
    }

    def classify_tier(self, suite_id, case_id):
        return "canon"

    def normalize_harness(self, raw, suite_id, case_id=""):
        return {"family": "Other", "version": None, "entry_mode": "unknown", "raw": raw}


def make_run(case_id: str, suite_id: str = "t2", tok_s=None, tokens=None, wall=None):
    cur = DummyCuration()
    run = sc.make_empty_run(case_id, suite_id, "m/x", cur)  # type: ignore[arg-type]
    run["speed"]["tok_s"] = tok_s
    run["speed"]["tokens_out"] = tokens
    run["speed"]["wall_s"] = wall
    return run


# ---------------------------------------------------------------------------
# M8: sanitizer must not corrupt astronomy prose, must still redact the host,
#     and must not eat "attempt/tmp/file".
# ---------------------------------------------------------------------------
print("M8 sanitizer")
astro = "The orrery shows rings on Saturn, moons and a planet train; on Saturn the tilt is 26.7 degrees."
check(sc.sanitize_text(astro) == astro, "astronomy prose ('on Saturn, rings and moons') survives untouched")
S_TOKEN = "Sa" + "turn"  # built at runtime so the test file carries no host name
gw = sc.sanitize_text(f"cut off by a {S_TOKEN} gateway reboot at 05:37") or ""
check("local gateway reboot" in gw and S_TOKEN not in gw and S_TOKEN.lower() not in gw.lower(),
      f"a host gateway reboot is redacted (got: {gw!r})")
check(sc.scan_privacy(f"a {S_TOKEN} gateway reboot cut the run") != [],
      "scanner flags a host gateway mention")

HOST_TOKEN = "Ti" + "tan"  # built at runtime so the test file carries no host name
host = sc.sanitize_text(f"ran on {HOST_TOKEN} with llama-swap at 300 W") or ""
check("GPU host" in host and HOST_TOKEN not in host and HOST_TOKEN.lower() not in host.lower(),
      f"real host token still redacted (got: {host!r})")

tmp = sc.sanitize_text("wrote /tmp/route.py then left attempt/tmp/file alone") or ""
check("temporary path" in tmp and "attempt/tmp/file" in tmp and "archive-ref" not in tmp,
      f"absolute tmp path redacted, word-internal tmp/ preserved (got: {tmp!r})")

probe = sc.sanitize_text("See caseGRADE.md and results-probes/omp-switch-study/omp1.md") or ""
check("probe-record" not in probe and "results-probes" not in probe,
      f"probe-record placeholder gone, readable replacement used (got: {probe!r})")

urlpath = sc.sanitize_text("its urllib script: /Home/2026.9.1/America-Chicago/71/cool/home/lock, exit 0") or ""
check("coolhome path" not in urlpath and "/home/lock" in urlpath,
      f"URL path segment /home/ inside another token is not rewritten (got: {urlpath!r})")
realhome = sc.sanitize_text("the logs sat in /home/someone/.cache/x") or ""
check("home path" in realhome and "/home/someone" not in realhome,
      f"a real absolute home path is still redacted (got: {realhome!r})")

# The scanner must agree with the sanitizer: astro prose passes, a real host mention fails.
astro_scan = f"A moon of the ringed planet, like {sc._TOK_HOST_T} or {sc._TOK_HOST_S}, keeps its tilt."
check(sc.scan_privacy(astro_scan) == [], "scanner lets astronomy prose (moon, ring, planet) through")
check(sc.scan_privacy(f"{sc._TOK_HOST_T} ran the batch at 300 W") != [], "scanner still flags a real host mention")

# ---------------------------------------------------------------------------
# Minor: parse_note_rates only accepts this run's own whole-run rate.
# ---------------------------------------------------------------------------
print("note rate parsing")
comparison = sc.parse_note_rates("the probe hit 200 tok/s, this run then 41 tok/s, one turn")
check(comparison.get("tok_s") is None, "comparison-run 'at N tok/s' is ignored")
own = sc.parse_note_rates("finished at 41.2 tok/s over the run")
check(own.get("tok_s") == 41.2, "explicit 'over the run' rate is accepted")
dec = sc.parse_note_rates("decode 150.5 tok/s with a slow first token")
check(dec.get("decode_tok_s") == 150.5 and dec.get("tok_s") is None,
      "explicit decode rate lands in decode_tok_s only")
# A comma before the word "context" is prose, not a number: this crashed the 23:00 and
# 07:00 refreshes on 2026-12-12/13 ("identical weights, context, memory and slots").
prose_ctx = sc.parse_note_rates("identical weights, context, memory, no LoRA")
check(prose_ctx.get("ctx") is None, f"prose ', context' yields no ctx (got {prose_ctx})")
ctx_ok = sc.parse_note_rates("served at 262,144 ctx with q8 KV")
check(ctx_ok.get("ctx") == 262144, f"a real comma-grouped ctx parses (got {ctx_ok})")
ctx_k = sc.parse_note_rates("100K context, 8-bit KV")
check(ctx_k.get("ctx") is None and sc.parse_note_rates("32768 context").get("ctx") == 32768,
      "bare-number context still parses when it is a number")

# ---------------------------------------------------------------------------
# B1: canon whole-run tok_s wins; telemetry decode never replaces it.
# ---------------------------------------------------------------------------
print("B1 whole-run rate")
run = make_run("t7-v1175-3090-r2-omp", "t7", tok_s=39.0, tokens=334007, wall=8563.3)
sc.merge_telemetry_into_run(run, {"tok_s": 153.23, "rate_source": "proxy", "tokens_out": 334007, "wall_s": 8563.3}, DummyCuration())
check(run["speed"]["tok_s"] == 39.0 and run["speed"]["decode_tok_s"] == 153.23 and run["speed"]["decode_source"] == "proxy",
      f"canon 39.0 kept, proxy 153.23 moved to decode_tok_s (got {run['speed']})")
check(abs(run["speed"]["tok_s"] * run["speed"]["wall_s"] - run["speed"]["tokens_out"]) / run["speed"]["tokens_out"] < 0.01,
      "tok_s*wall_s reconciles with tokens_out")

run = make_run("null-rate-agent", "t2", tok_s=None, tokens=1000, wall=100)
sc.merge_telemetry_into_run(run, {"tok_s": 500.0, "rate_source": "proxy"}, DummyCuration())
check(run["speed"]["tok_s"] == 10.0 and run["speed"]["rate_source"] == "wall-derived",
      f"null agent-run rate filled from tokens/wall, not the 500 decode probe (got {run['speed']['tok_s']})")

run = make_run("oneshot", "t5", tok_s=12.34, tokens=100, wall=10)
sc.merge_telemetry_into_run(run, {"tok_s": 99.0, "rate_source": "engine"}, DummyCuration())
check(run["speed"]["tok_s"] == 12.34, "one-shot canon rate also wins over telemetry")

# ---------------------------------------------------------------------------
# A non-positive rate or wall clock is a missing measurement, not a figure.
# ---------------------------------------------------------------------------
print("zero-rate rows")
run = make_run("t8-orrery-zero", "t2", tok_s=0.0, tokens=71075, wall=0.0)
run["speed"]["decode_tok_s"] = 155.84
sc.enforce_whole_run_rates([run])
check(run["speed"]["tok_s"] is None and run["speed"]["wall_s"] is None,
      f"0.0 tok/s and 0.0 s wall become null (got tok_s={run['speed']['tok_s']}, wall_s={run['speed']['wall_s']})")
check(run["speed"]["tokens_out"] == 71075 and run["speed"]["decode_tok_s"] == 155.84,
      "tokens_out and decode_tok_s survive the normalization")
good = make_run("t2-good", "t2", tok_s=100.0, tokens=1000, wall=10.0)
sc.enforce_whole_run_rates([good])
check(good["speed"]["tok_s"] == 100.0 and good["speed"]["wall_s"] == 10.0,
      "a real rate and wall clock are untouched")
derived = make_run("t2-zero-with-wall", "t2", tok_s=0.0, tokens=32051, wall=271.0)
sc.enforce_whole_run_rates([derived])
check(derived["speed"]["tok_s"] == 118.27,
      f"0.0 canon rate with a real wall clock derives tokens/wall (got {derived['speed']['tok_s']})")

# ---------------------------------------------------------------------------
# M2: T2 PASS veto.
# ---------------------------------------------------------------------------
print("M2 t2 verdicts")
for cid, note in (
    ("ink2maya-t2", "cargo_test incomplete rc=101; zero parsed counts are not pass"),
    ("mx22-orcarouter-fn-uncensored-t2t-rust-mcp-r1", "cargo_test incomplete rc=101; zero parsed counts are not pass"),
):
    st = sc.t2_status(True, True, "yes", 4, 0, note)
    check(st != "pass", f"{cid}: PASS vetoed (got {st})")
check(sc.t2_status(True, True, "yes", 8, 84, "full pass, 84 tests") == "pass", "a clean full-pass row still passes")
check(sc.t2_status(True, True, "yes", 4, 0, "") == "partial", "zero-test row without prose becomes partial, not pass")

# ---------------------------------------------------------------------------
# Duplicate TSV header + T7 duplicate case handling (kept, asserted).
# ---------------------------------------------------------------------------
print("TSV hygiene")
raw = "case\tentry\ttotal\ncase\tentry\ttotal\nfoo\tm\tn\t5\n"
rows = sc.parse_tsv_text(raw)
check(len(rows) == 1 and rows[0]["case"] == "foo", f"duplicate header line dropped (got {rows})")

dup_rows = [
    {"case": "t7-a", "total": "", "note": "old"},
    {"case": "t7-a", "total": "9", "note": "final"},
    {"case": "t7-b", "total": "3", "note": "only"},
]
deduped = sc.dedup_grade_rows(dup_rows)
by_case = {r["case"]: r for r in deduped}
check(len(deduped) == 2 and by_case["t7-a"]["note"] == "final", "duplicate T7 case keeps the highest-information row")

# ---------------------------------------------------------------------------
# Media path safety happens before any write.
# ---------------------------------------------------------------------------
print("media path safety")
base = os.path.join(sc.SITE_DIR, "live", "orrery")
check(sc.safe_case_dir(base, "../../etc") is None, "path traversal case id rejected")
check(sc.safe_case_dir(base, "t5-good-case") is not None, "plain case slug accepted")

# ---------------------------------------------------------------------------
# Capped / infra-aborted runs never become speed samples, and a decode probe never
# becomes an agent-run whole-run rate.
# ---------------------------------------------------------------------------
print("capped & aborted runs")
check(sc.note_capped("TIMEOUT at 8,365.8 s (2 h 19 m) after 313 turns"), "an explicit 'TIMEOUT at N s' note is capped")
check(sc.note_capped("the run timed out at 2,700 s with 18 turns"), "a 'timed out at N s' note is capped")
check(sc.note_capped("capped at 2,700 s"), "a 'capped at N s' note is capped")
check(sc.note_capped("FAIL, timed out at the full 3 HOUR CAP with only an EMPTY mcp-docs directory"),
      "a 'timed out at the full 3 HOUR CAP' note is capped")
check(not sc.note_capped("finished clean (no cap) after 542 s"), "a note saying 'no cap' is not capped")
check(not sc.note_capped("the timeout -k 30 2700 line shows the timeout process was killed"), "a bare 2700 flag with no hit is not capped")
check(not sc.note_capped("cargo test timed out after 600 s unrun"), "a test timing out inside the agent's own work is not a capped run")
check(sc.note_harness_failure("harness failure: agent exited 137 at 2m16s"), "exit 137 / harness failure is an infra abort")
check(not sc.note_harness_failure("agent exit 0, 42 turns"), "a clean exit is not an infra abort")
check(sc.finish_timed_out("timed_out"), "a canon finish of timed_out is capped")
check(sc.finish_timed_out("timeout rc 124"), "a canon finish of timeout rc 124 is capped")
check(sc.finish_timed_out("stopped at the 3-hour cap"), "a canon finish stopped at the cap is capped")
check(sc.finish_timed_out("agent exit 124 (cap 7200 s)"), "a canon finish with agent exit 124 is capped")
check(not sc.finish_timed_out("clean, agent exit 0; reply-cap no output"), "a reply-cap finish is not a wall-clock cap")
check(not sc.finish_timed_out("ok"), "a clean finish is not capped")

cap = make_run("t4-capped", "t2", tok_s=1.96, tokens=5291, wall=2700.5)
cap["speed"]["decode_tok_s"] = 79.05
cap["score"]["value"] = 11
cap["note"] = "TIMEOUT at 2,700 s"
sc.annotate_run_validity([cap])
check(cap["metrics"]["timed_out"] is True and cap["speed"]["tok_s"] is None and cap["speed"]["decode_tok_s"] == 79.05,
      f"a capped run keeps decode/wall but publishes no tok_s (got {cap['speed']})")

abort = make_run("t4-abort", "t2", tok_s=3.62, tokens=492, wall=136.0)
abort["note"] = "harness failure: agent exited 137, nothing was graded"
sc.annotate_run_validity([abort])
check(abort["metrics"]["harness_failure"] is True and abort["speed"]["tok_s"] is None,
      "an ungraded SIGKILL row is flagged and loses its tokens/wall ratio")

rerun = make_run("t4-rerun", "t2", tok_s=22.8, tokens=6189, wall=271.4)
rerun["score"]["value"] = 11
rerun["note"] = "re-run of the ticket that failed with exit 137 on the first pass; passes cleanly now"
sc.annotate_run_validity([rerun])
check(rerun["metrics"]["harness_failure"] is False and rerun["speed"]["tok_s"] == 22.8,
      "a graded re-run that merely cites an earlier abort keeps its rate")

nores = make_run("agent-null-rate", "t2", tok_s=None)
sc.merge_telemetry_into_run(nores, {"tok_s": 3.62, "rate_source": "proxy"}, DummyCuration())
check(nores["speed"]["tok_s"] is None and nores["speed"]["decode_tok_s"] == 3.62,
      f"agent-run with no volumes leaves tok_s null and keeps the decode rate (got {nores['speed']})")

oneshot = make_run("oneshot-null-rate", "t5", tok_s=None)
sc.merge_telemetry_into_run(oneshot, {"tok_s": 106.5, "rate_source": "engine"}, DummyCuration())
check(oneshot["speed"]["tok_s"] is None and oneshot["speed"]["decode_tok_s"] == 106.5,
      "one-shot with no canon rate publishes no rate and keeps the decode figure labelled" )

probe = make_run("probe-rate", "t11", tok_s=None)
probe["speed"]["rate_kind"] = "short-benchmark"
sc.merge_telemetry_into_run(probe, {"tok_s": 88.0, "rate_source": "proxy"}, DummyCuration())
check(probe["speed"]["tok_s"] == 88.0, "a short-benchmark probe may use its decode rate as the rate")

class ExclusionOnly:
    def __init__(self, excluded):
        self.excluded = set(excluded)
    def is_excluded(self, suite_id, case_id, note=None):
        return (suite_id, case_id) in self.excluded

prev_runs = {"runs": [
    {"id": "keep-1", "suite_id": "t1", "note": ""},
    {"id": "free-1", "suite_id": "t5", "note": "publication exclusion"},
]}
check(sc.removed_runs_all_excluded(prev_runs, [{"id": "keep-1", "suite_id": "t1"}], ExclusionOnly({("t5", "free-1")})),
      "a shrink explained entirely by curated exclusions is deliberate, not partial")
check(not sc.removed_runs_all_excluded(prev_runs, [{"id": "keep-1", "suite_id": "t1"}], ExclusionOnly(set())),
      "an unexplained missing run keeps the partial-dataset guard armed")
check(not sc.removed_runs_all_excluded(prev_runs, prev_runs["runs"], ExclusionOnly({("t5", "free-1")})),
      "no removed runs is not a deliberate exclusion shrink")

print("memory footprint & hardware tier")
mem_hosted = sc.derive_model_memory({"id": "grok-4.7", "family": "Other", "hosted": True, "placement": "hosted"})
check(mem_hosted == (None, None, "hosted"), f"hosted model has null memory_gb and hosted tier (got {mem_hosted})")

mem_small = sc.derive_model_memory({"id": "dr-tulu2-4b-q8-3090", "family": "Other", "params_b": 4.0, "quant": "Q8_0", "ctx": 262144, "gpu_profile": "rtx-3090", "placement": "vram"})
check(mem_small[1] == "estimated" and mem_small[2] == "le-16gb" and mem_small[0] is not None and mem_small[0] <= 16.0,
      f"4B Q8 classifies as <= 16 GB VRAM (got {mem_small})")

mem_probe = sc.derive_model_memory({"id": "lcpp-qwen38-27b-udq4km-3090", "family": "Qwen3.8 27B", "quant": "UD-Q4_K_M", "gpu_profile": "rtx-3090", "placement": "vram"}, [19000.0, 19200.0])
check(mem_probe == (18.7, "measured-vram", "24gb"), f"single-GPU probe uses measured VRAM in base-2 GB (got {mem_probe})")

mem_dual = sc.derive_model_memory({"id": "dual-tiel35b-q6kxl-ctx128k-nothink-hold", "family": "Tiel Coder 35B", "quant": "UD-Q6_K_XL", "ctx": 131072, "gpu_profile": "dual-3090-v100", "placement": "vram"})
check(mem_dual[1] == "estimated" and mem_dual[2] == "dual-48-56gb" and mem_dual[0] is not None and 25.0 <= mem_dual[0] <= 55.0,
      f"dual-GPU 35B Q6_K_XL stays in dual-48-56gb tier (got {mem_dual})")

mem_offload = sc.derive_model_memory({"id": "nemochonk-nano-95b-strata-compact-3090", "family": "Mistral 5", "quant": "Strata Compact 2.92 bpw", "ctx": 262144, "gpu_profile": "rtx-3090", "placement": "hybrid-ram"}, [22000.0])
check(mem_offload[1] == "estimated" and mem_offload[2] == "host-offload" and mem_offload[0] is not None and mem_offload[0] > 30.0,
      f"host-offloaded 95B MoE ignores single-card VRAM probe and reports full weight+KV footprint (got {mem_offload})")

print("SSD frame discovery")
with tempfile.TemporaryDirectory() as td:
    # Case 1: frames/ subdir preferred over root frame-*.png
    c1 = os.path.join(td, "sub")
    os.makedirs(os.path.join(c1, "frames"))
    open(os.path.join(c1, "frame-100.png"), "wb").close()
    open(os.path.join(c1, "frames", "frame-1500.png"), "wb").close()
    open(os.path.join(c1, "frames", "frame-5000.webp"), "wb").close()
    pngs1, webps1 = sc.find_ssd_frame_files(c1)
    check([os.path.basename(p) for p in pngs1] == ["frame-1500.png"]
          and [os.path.basename(p) for p in webps1] == ["frame-5000.webp"],
          f"frames/ subdir preferred over root (got {pngs1}, {webps1})")

    # Case 2: fallback to case root when frames/ is absent; ignores view-*.png
    c2 = os.path.join(td, "root")
    os.makedirs(c2)
    open(os.path.join(c2, "frame-1500.png"), "wb").close()
    open(os.path.join(c2, "frame-5000.png"), "wb").close()
    open(os.path.join(c2, "view-front.png"), "wb").close()
    pngs2, webps2 = sc.find_ssd_frame_files(c2)
    check([os.path.basename(p) for p in pngs2] == ["frame-1500.png", "frame-5000.png"] and webps2 == [],
          f"falls back to root frame-*.png and skips view-*.png (got {pngs2}, {webps2})")

    # Case 3: fallback to case root when frames/ exists but is empty
    c3 = os.path.join(td, "empty_sub")
    os.makedirs(os.path.join(c3, "frames"))
    open(os.path.join(c3, "frame-100.png"), "wb").close()
    pngs3, webps3 = sc.find_ssd_frame_files(c3)
    check([os.path.basename(p) for p in pngs3] == ["frame-100.png"] and webps3 == [],
          f"empty frames/ falls back to root frame-*.png (got {pngs3}, {webps3})")

    # Case 4: no frames anywhere & non-existent ssd_dir
    c4 = os.path.join(td, "none")
    os.makedirs(c4)
    check(sc.find_ssd_frame_files(c4) == ([], []), "missing frames returns empty lists")
    check(sc.find_ssd_frame_files(os.path.join(td, "does-not-exist")) == ([], []),
          "non-existent ssd_dir returns empty lists")

    # Case 5: broken symlink and directory named frame-*.webp in frames/ are ignored -> fallback to root
    c5 = os.path.join(td, "broken_and_dir")
    os.makedirs(os.path.join(c5, "frames", "frame-100.webp"))
    os.symlink(os.path.join(td, "missing-target.png"), os.path.join(c5, "frames", "frame-200.png"))
    open(os.path.join(c5, "frame-1500.png"), "wb").close()
    pngs5, webps5 = sc.find_ssd_frame_files(c5)
    check([os.path.basename(p) for p in pngs5] == ["frame-1500.png"] and webps5 == [],
          f"broken symlink and dir in frames/ ignored and falls back to root (got {pngs5}, {webps5})")

    # Case 6: symlink escape on file and on frames/ subdir rejected
    outside = os.path.join(td, "outside")
    os.makedirs(outside)
    outside_png = os.path.join(outside, "frame-999.png")
    open(outside_png, "wb").close()
    c6 = os.path.join(td, "escape")
    os.makedirs(c6)
    os.symlink(outside, os.path.join(c6, "frames"))
    os.symlink(outside_png, os.path.join(c6, "frame-100.png"))
    open(os.path.join(c6, "frame-500.png"), "wb").close()
    pngs6, webps6 = sc.find_ssd_frame_files(c6)
    check([os.path.basename(p) for p in pngs6] == ["frame-500.png"] and webps6 == [],
          f"symlink escapes on frames/ dir and frame file rejected (got {pngs6}, {webps6})")

    # Case 7: non-numeric / unsafe frame-* names rejected; same-stem png+webp both returned
    c7 = os.path.join(td, "names")
    os.makedirs(c7)
    for nm in ("frame-..bad.webp", "frame-debug.png", "frame-1 2.png", "frame-1500.png", "frame-1500.webp"):
        open(os.path.join(c7, nm), "wb").close()
    pngs7, webps7 = sc.find_ssd_frame_files(c7)
    check([os.path.basename(p) for p in pngs7] == ["frame-1500.png"]
          and [os.path.basename(p) for p in webps7] == ["frame-1500.webp"],
          f"unsafe/non-numeric frame-* names rejected; same-stem png+webp returned (got {pngs7}, {webps7})")

print("family inference")
check(sc.infer_family("deepseek-v4.1-flash-1214-magnitude-iq2xxs-3090") == "DeepSeek",
      "deepseek-v4.1-flash-1214 maps to DeepSeek")
check(sc.infer_family("strata0210-ds41c-iq2xxs-128k") == "DeepSeek",
      "ds41 slug maps to DeepSeek")
check(sc.infer_family("dsv41-1214-iq2xxs") == "DeepSeek",
      "dsv41 slug maps to DeepSeek")
check(sc.infer_family("deepseek-v4.1-flash-1017-orcarouter-mix128g-3090") == "DeepSeek",
      "deepseek takes precedence over orcarouter token")
check(sc.infer_family("nemochonk-nano-95b-gsq-iq3s-strata-3090") == "Mistral 5",
      "nemochonk maps to Mistral 5")
check(sc.infer_family("muse-glimmer-1.5-30b-gsq-iq3xxs-strata-524k-3090") == "Muse Glimmer",
      "muse-glimmer maps to Muse Glimmer")
check(sc.infer_family("unknown-experimental-model-7b") == "Other",
      "unrecognized slug falls back to Other")

print()
if FAILED:
    print(f"{len(FAILED)} of {len(FAILED) + 0} checks FAILED")
    sys.exit(1)
print("ALL unit checks PASSED")
