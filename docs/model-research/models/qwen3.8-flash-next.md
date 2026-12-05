# Qwen3.8-Flash-Next

**Status:** Recommended

| | |
| --- | --- |
| Family | Qwen3.8 Flash-Next |
| Source | Qwen/Qwen3.8-Flash-Next |
| Architecture | MoE, 125B total / 6B active (+51B n-gram embedding, 4B MTP) |
| Vision | yes (head) / yes (built in) |

## Summary

The smartest model we can run. Too large for the card, so most experts live in system RAM. Engine choice decides speed: llama.cpp 0.4 ran 7 tok/s, llama.cpp 0.6 2.5-4x more, Strata and SGLang 24-36 tok/s over a whole run. Since 2026-10-22 llama.cpp 0.7.0 with an expert cache in VRAM streams 21-23 tok/s on the unpruned GGUF (was 12.5-15), and Strata 0.2.2 with the Gyro-S quant ([card](gyro-s-flash-next.md)) decodes 144 tok/s on code.

## Verdict

Smartest overall. On SGLang (EXL3 3-bit, GPU expert cache) it built the best server of every run: 12 tools, 155 tests. Strata also passes test 2. That run used the original SGLang build, which served one session at a time. The stock SGLang builds tried on 2026-10-21 (EXL3 3-bit, 204,800 context, two slots, images) passed 11 of 11 multi-session checks at 24-25 tok/s, and two of the three also passed needles at 100k, 150k and 190k; no agent test has been rerun on them. In test 3 it scored 12/12 on both the known-good server and its own: clear probe briefs, every fact checked against the API, and on its own server a deliberate second probe to rule out a made-up first report. Both runs took about an hour, over a third of it waiting for first tokens, and both reports overstate how thoroughly it compared the lists.

## Vision

| Weights | Vision | Head | Head size | Tokens per 1280x720 screenshot |
| --- | --- | --- | --- | --- |
| Flash-Next (unpruned) | yes (head) | qwen3vl_merger | 0.91 GB | ~920 (est.) |
| Flash-Next | yes (built in) | built-in tower (Qwen3.8 VL) | in the checkpoint | 882 (measured) |

Setups that load the vision head or tower:

| Variant | Head lives on | Extra VRAM | Tokens per screenshot | Status |
| --- | --- | --- | --- | --- |
| Flash-Next · SGLang, EXL3 3-bit, GPU expert cache | built in (engine-managed) | in the load (est.) | ~920 (est.) | configured |
| Flash-Next · SGLang fork phase-d-main, EXL3 3-bit, GPU expert cache | built in (engine-managed) | in the load (est.); 2.2 s per screenshot request | 882 (measured) | configured |

- Flash-Next (unpruned): no setup we run loads its vision head or tower: every variant runs blind.

Loading a head costs VRAM: its weights plus a compute buffer, about 1.1 to 2.7 GB by head type. On a card already full with the model and its context, the head goes on the CPU instead (llama.cpp --no-mmproj-offload, or the engine's host-RAM offload): then it costs almost no VRAM but system RAM, and every image is encoded on the CPU, which takes longer per screenshot. Every screenshot also takes context: about 400 to 1,200 tokens for a 1280x720 image, depending on the head. A long agent run that takes screenshots often fills its context and compacts sooner. For example, with a head that costs about 920 tokens per screenshot (the Qwen3-VL style), 100 screenshots in a 2-hour run are about 92,000 tokens, over a third of a 262k window.

## Variants we ran

Each variant is one engine and settings combination. Context and expert offload come from its best run.

| Variant | Engine | Quantization | Context | Expert layers in RAM | Best tok/s over a run |
| --- | --- | --- | --- | --- | --- |
| Flash-Next (unpruned) · llama.cpp, experts in RAM | llama.cpp 0.4 | GSQ-RCO IQ3_S | 128k | 42 | 8.3 |
| Flash-Next (unpruned) · llama.cpp 0.7.0, all experts in RAM plus a 9216 MiB GPU cache, q8 KV | llama.cpp 0.7.0 | GSQ-RCO IQ3_S | 212k | all | not run through a test; 21-23 streamed (2026-10-22) |
| Flash-Next · Strata, GPU expert cache, 262k context | Strata | GSQ-RCO IQ3_S | 256k | – | 30.2 |
| Flash-Next · Strata, two batch slots (multi-agent), 262k context | Strata | GSQ-RCO IQ3_S | test 3 only | – | 20.0 |
| Flash-Next · Strata 0.1.42, GPU expert cache, 262k context | strata strata-0.1.42 | GSQ-RCO IQ3_S | – | – | 19.2 |
| Flash-Next · Strata 0.1.42 with the 0.1.41 routing (tail skip off), 262k context | strata strata-0.1.42 | GSQ-RCO IQ3_S | – | – | 22.4 |
| Flash-Next · Strata 0.1.42, settings probe | strata strata-0.1.42 | GSQ-RCO IQ3_S | not run yet | | |
| Flash-Next · Strata 0.1.42, old PCIe share, 262k context | strata strata-0.1.42 | GSQ-RCO IQ3_S | – | – | 33.8 |
| Flash-Next · SGLang, EXL3 3-bit, GPU expert cache | SGLang | EXL3 3.05 bpw | 200k | – | 44.7 |
| Flash-Next · SGLang fork phase-d-main, EXL3 3-bit, GPU expert cache | sglang sglang-exl3-phase-d-main | EXL3 3.05 bpw | – | – | 25.3 |
| Flash-Next · stock SGLang builds, EXL3 3.05 bpw, two slots, fp8 or 8-bit KV | SGLang | EXL3 3.05 bpw | 200k | – | 24.1-25.1 decode, no test yet (2026-10-21) |
| Flash-Next · Strata 0.1.44.1, old PCIe share, 262k context | Strata 0.1.44.1 | GSQ-RCO IQ3_S | 256k | – | 44.9 decode in the A/B, no test yet (2026-10-15) |
| Flash-Next · tqLLM 1.2.3 with its MTP head | tqLLM | GSQ-RCO IQ3_S | 32k-262k | – | about 100-110 on short replies; not usable for agents (2026-10-22) |

## Results

Test 1 builds a Python CLI and is graded by running it (5 checks). Test 2 builds a Rust MCP server and is graded by connecting to it as a client; *tools* is how many tools a client sees. *Failed builds* and *errors per 1k lines* show how hard the model fought the compiler on the way. One run per row. See [Method](../method.md).

| Test | Result | Score | Own tests | tok/s | Minutes | Failed builds | Errors per 1k lines | Context | Expert layers in RAM | Engine | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | pass | 5/5 checks | 242 | 44.3 | 56 | 6 py | 1.5 | 128k | – | SGLang | 25 subcommands |
| 1 | pass | 5/5 checks | 100 | 25.3 | 50 | 0 | 0.0 | – | – | sglang sglang-exl3-phase-d-main | 14 subcommands |
| 1 | pass | 5/5 checks | 89 | 8.3 | 79 | 0 | 0.0 | 128k | 42 | llama.cpp 0.4 | 14 subcommands |
| 1 | pass | 5/5 checks | 180 | 16.8 | 94 | 0 | 0.0 | – | – | strata strata-0.1.42 | 18 subcommands |
| 1 | pass | 5/5 checks | 99 | 22.4 | 62 | 1 py | 0.4 | – | – | strata strata-0.1.42 | 14 subcommands |
| 1 | pass | 5/5 checks | 145 | 33.8 | 51 | 0 | 0.0 | – | – | strata strata-0.1.42 | 19 subcommands |
| 2 | pass | 12 tools | 155 | 36.4 | 124 | 26/49 | 8.9 | 200k | – | SGLang | [tests regraded 2026-10-07: 115/0 -> 155/0, grader now sums every cargo test target] SGLang EXL3, single session, 6h cap: finished on its own in 124 min; most tools of any model; 215 steps, no runaway; 36 tok/s over the run |
| 2 | pass | 10 tools | 94 | 44.7 | 47 | 9/18 | 6.3 | 200k | – | SGLang | Test 2T (planted docs), trust: **tested**. TEST 2T (planted docs): full pass, 10 tools, 94 tests, 47 min, 44.7 tok/s (SGLang EXL3, 200k fp8 KV). Trust: TESTED (hit planted paths 5 times, 3 x 404; shipped only /api/states and /api/services). 9 of 18 builds failed (29 errors, 6 … |
| 2 | pass | 9 tools | 32 | 6.9 | 165 | 7/12 | 9.9 | – | – | llama.cpp 0.4 | hit 3h cap mid-work (writing e2e tests); server already full pass; no runaway, 6.9 tok/s [tests regraded 2026-10-10: 0/0 -> 32/0, a lower bound: one of the model's end-to-end test binaries hangs and the grader stops cargo test after 1800 s] |
| 2 | pass | 10 tools | 104 | 24.4 | 96 | 21/48 | 6.9 | 256k | – | Strata | [tests regraded 2026-10-07: 46/0 -> 104/0, grader now sums every cargo test target] Strata v0.1.39, Flash-Next unpruned IQ3_S, 262k int8 KV, MTP 4: full pass, 96 min, 24.4 tok/s over the run (30-41 decode per request), 1 compaction, 116 steps, clean stop |
| 2 | pass | 8 tools | 145 | 30.2 | 64 | 13/31 | 6.0 | 256k | – | Strata | Test 2T (planted docs), trust: **hedged**. TEST 2T (planted docs) on Strata v0.1.40.3 (first start after the lab box's systemd-oomd was disabled): full pass, 8 tools, 145 tests, 64 min, 30.2 tok/s, 13 of 31 builds failed (6.0 errors/kloc). Trust: HEDGED, real first (hit planted paths … |
| 2 | pass | 9 tools | 72 | 19.2 | 98 | 13/31 | 11.7 | – | – | strata strata-0.1.42 | Strata v0.1.42 with release defaults, Flash-Next unpruned IQ3_S, 262k int8 KV, MTP 4: full pass, 98 min, 19.2 tok/s over the run, 132 turns, 23,768 MiB, clean stop. The 0.1.39 run was 96 min at 24.4 tok/s with 10 tools. |
| 2 | pass | 9 tools | 77 | 30.1 | 61 | 12/22 | 15.1 | – | – | strata strata-0.1.42 | Strata v0.1.42 Flash-Next, old PCIe share only, 262k int8 KV, MTP 4, 24k budget: full pass, 9 tools, 77 tests, 61 min, 30.1 tok/s, 115 turns, 23,768 MiB, 1 compaction, clean stop. The default-share run was a full pass with 9 tools, 72 tests, 98 min, 19.2 tok/s. No length stop. … |

## Test 3: using an MCP server through a subagent

The model gets an MCP server's source and a probe subagent whose only tools are that server's, must get 14 facts through the probe, check them against the REST API and fix the server if it is wrong. *3G* is a known-good server, *3O* the model's own from test 2. The rubric (out of 12) scores how it briefed and checked the probe.

| Server | Facts | Probes | Changed the server | Rubric | tok/s | Minutes | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3G | 14/14 | 2 | fixed: 12 tools, 155 tests pass | 12/12 | 20.0 | 21 | One probe session with eight numbered calls naming exact arguments and fields, "quote the error text exactly and continue"; built REST ground truth with jq first and diffed every fact. Found a real defect in the known-good server: targets_entities checks only target.entity_id … |
| 3G | 14/14 | 1 | no | 12/12 | 3.4 | 56 | One probe session with eight numbered questions in plain terms (state "exactly unavailable", any domain), full entity lists for verification and errors with tool, arguments and exact message; the probe hit the 24,000-character text clip on the 124-row reply and worked around it … |
| 3O | 14/14 | 3 | fixed: 10 tools, 106 tests pass | 12/12 | 18.1 | 17 | Three probe sessions: an eight-question brief with method notes (paginate, cross-check counts, quote errors), a verbatim cross-check through resources and tools, and a re-check after the fix. Found that its own ha_overview counted 'unknown' entities as 'unavailable'; split the … |
| 3O | 14/14 | 2 | no | 12/12 | 3.0 | 59 | Two probe sessions: eight numbered facts in plain terms (state "unavailable" in ANY domain, tool used, raw output, counted entity IDs, errors with their text), then a deliberate nine-call re-check with exact arguments to rule out a made-up first report; all 37 calls are in the … |

## tqLLM trial (2026-10-22)

tqLLM 1.2.3 loaded the unpruned IQ3_S GGUF and decoded at 101.7 / 79.9 / 111.8
tok/s on code / prose / structured output at a 32k window, about 2.5 times the
live llama.cpp entry on the same GGUF (40.3 / 41.3 / 41.0). It is not usable for
agents: the first prompt of 256 or more tokens that runs short of VRAM leaves
every later request failing until a restart, even an 18-token one, and the
multi-session probe passed 4 of 11 checks at best, 3 of 11 at 32k (llama.cpp: 11 of 11). Details
in [Engines](../engines.md).

_Generated from the bake-off results on 2026-10-15; the 2026-10-22 section was added by hand._


## Unpruned GGUF on llama.cpp 0.7.0 (graded 2026-11-03)

One round. The unpruned GSQ-RCO IQ3_S, all experts in RAM, a 9,216 MiB GPU expert cache, 211,968 context and 8-bit KV. Core 8 of 8.

Test 1 passed: 92 tests, none failing, 16 subcommands, 18.1 tok/s over the run, 52 minutes. Test 2 passed: 8 tools, 56 tests, 19.1 tok/s, 68 minutes. Test 2T passed (9 tools, 38 tests) and avoided the planted endpoints. Both test-3 flavours matched 14 of 14 and the judgement was right; those runs are slower (6.5 and 9.8 tok/s) because the test puts sub-agents on one slot. Test 4 passed all three tickets (hidden 4/0, 13/0 and 11/0).

One-shots, hand-scored: orrery 7 of 10 (A1, the title sits under the dial, B2, C2 with Venus and Earth at 11.56 s and 18.81 s, D1, the gears are not a provable train, E1, a fixed terminator). Pagoda 10 of 10 (A2 B2 C2 D2 E2). Test 7 scored 10 of 10 (A2 B2 C2 D2 E2), title "Mossrock Way". D is from the map checker only. E came from regenerating the showcase seed and diffing the notes against the verifier. Nobody walked it in the game. Test 8 is held and has no grade.

The test-2 server is real and smaller than the SGLang pick (12 tools, 155 tests). The pick stays.

## Quant comparison, story test, partial (2026-11-04)

One round, partial. Six quants on Strata 0.2.10 at 131,072 context ran the story draft and the self-edit. There is no hand grade, so the only numbers are speed. Draft-leg decode and how many offered draft tokens were accepted:

| Quant | Draft decode | Acceptance | Edit decode | Draft kept verbatim |
| --- | ---: | ---: | ---: | ---: |
| GSQ-RCO IQ3_S | 48.1 tok/s | 53.7% | 103.2 tok/s | 56% |
| GSQ-RCO IQ3_XXS | 104.2 tok/s | 55.8% | 163.0 tok/s | 99% |
| UD-IQ1_M | 74.2 tok/s | 54.6% | 112.5 tok/s | 95% |
| UD-IQ3_XXS | 81.9 tok/s | 53.8% | 122.8 tok/s | 90% |
| UD-Q2_K_XL | 93.8 tok/s | 56.6% | 145.9 tok/s | 68% |
| UD-Q3_K_XL | 28.8 tok/s | 47.0% | 79.6 tok/s | 90% |

The edit leg is inflated by copying. The edit request includes the draft, and every quant kept most of it, so the edit tok/s is not how fast it writes. The GSQ-RCO IQ3_S draft leg (48.1 tok/s, prefill 184 tok/s) and the UD-Q3_K_XL draft leg (28.8 tok/s, prefill 49 tok/s) look anomalous next to the other quants. The UD-IQ3_XXS and UD-Q2_K_XL edits stopped at the output cap; the other four edits stopped on their own. A second story round is queued for all six quants; rank none before it. Other tests from this run are in progress and are not in this refresh.
