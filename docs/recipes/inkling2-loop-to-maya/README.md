# Converting Rolled `inkling2_loop` GGUFs to Maya (`maya-ik2`)

Community fine-tunes and quantizations of Inkling 2 Mini (such as `migtissera/Tess-4.5-26B-A3B-GGUF` and `nokeepai/Inkling-2-Mini-Unbound-GGUF`) are released in llama.cpp's rolled `inkling2_loop` GGUF format (PR #32704). Maya's `maya-ik2` engine expects the unrolled `inkling2` metadata and tensor naming layout.

[`convert_inkling2_loop_to_maya.py`](convert_inkling2_loop_to_maya.py) is a standalone Python 3 + NumPy converter that rewrites rolled `inkling2_loop` GGUFs into Maya-loadable `inkling2` GGUFs in streaming 64 MB chunks (no PyTorch, no GPU, and no llama.cpp build required).

## Requirements

- Python 3.10+
- `numpy`

## Quick start

Run the built-in self-test first (checks bit-exact `Q5_0 -> Q8_0` and `Q4_K -> Q5_K` block conversions):

```bash
python3 convert_inkling2_loop_to_maya.py --selftest
```

### 1. Native NVFP4 / Q8_0 checkpoints (100% lossless, zero re-quantization)

Checkpoints whose experts are `NVFP4` and whose dense / non-expert weights are `Q8_0` (e.g. `Tess-4.5-Inkling-2-Mini-NVFP4.gguf`) convert with zero re-quantization. One output file runs natively on both Maya `v1.1.83+` (Ampere / RTX 3090) and Maya `v1.1.75` (Volta / Tesla V100):

```bash
python3 convert_inkling2_loop_to_maya.py \
  --src Tess-4.5-Inkling-2-Mini-NVFP4.gguf \
  --dst Tess-4.5-Inkling-2-Mini-NVFP4-maya.gguf
```

### 2. `Q4_K_M` checkpoints

- **Maya `v1.1.83+` (e.g. RTX 3090 / SM86+):** keeps native `Q4_K` MoE experts and only upcasts `Q5_0` (bit-exact) and `attn_rel.weight` (`Q4_K -> Q8_0` so fused attention matches):

```bash
python3 convert_inkling2_loop_to_maya.py \
  --src Inkling-2-Mini-Unbound-v3-Q4_K_M.gguf \
  --dst Inkling-2-Mini-Unbound-v3-Q4_K_M-maya.gguf
```

- **Maya `v1.1.75` (e.g. Tesla V100 / SM70):** pass `--q4k-to-q8` to upcast the remaining `Q4_K` tensors to `Q8_0`. Maya `v1.1.75` checks `F % block_values == 0` on expert rows, and `1152 % 256 != 0` rejects 256-value `Q4_K` super-blocks while 32-value `Q8_0` blocks load cleanly:

```bash
python3 convert_inkling2_loop_to_maya.py \
  --src Inkling-2-Mini-Unbound-v3-Q4_K_M.gguf \
  --dst Inkling-2-Mini-Unbound-v3-Q4_K_M-maya-q8.gguf \
  --q4k-to-q8
```

The converter writes to a `.part` temporary file, atomically renames on completion, and runs post-write header, tensor-count, and spot-check verification against the source file.

## What the converter transforms

1. **Metadata keys (`inkling2_loop.*` -> `inkling2.*`):**
   - Sets `general.architecture = "inkling2"`.
   - Expands `block_count` from physical layers (`24`) to total visits (`48`), and expands per-layer arrays (`attention.head_count`, `attention.head_count_kv`, `attention.sliding_window_pattern`) along the loop schedule (`0..core0-1`, `core0..core1-1` repeated `num_loops` times, `core1..n_layer-1`).
   - Maps `loop.count` -> `num_loops`, `loop.start` -> `loop.core_start`, `loop.end` -> `loop.core_end`, preserves `loop.gate_rank`, and drops `loop.varying` (after verifying it is `false`).
2. **Core loop gate renames (raw bytes copied verbatim):**
   - `blk.L.loop_{q_ctrl,k_ctrl,v_ctrl,ffn_ctrl}_{down,forget,gain}.weight`
   - `-> blk.L.loop_{attn,k,v,mlp}_{down,forget,gain}.weight`
3. **Message-query repacking (raw FP32 rows preserved):**
   - Packs per-layer `blk.{core0..core1-1}.loop_msg_query.weight` (`[C, 4]`) into `loop_res_query.weight` (`[C, 2*n_core]`, rows `0, 3`) and `loop_kv_res_query.weight` (`[C, 2*n_core]`, rows `1, 2`).
4. **Lossless `Q5_0 -> Q8_0` upcast:**
   - Preserves the exact FP16 block scale `d` and maps 5-bit quants `q5 - 16` into `[-16, 15]` as `int8` — every dequantized float is bit-identical to `dequantize_row_q5_0`.
5. **`attn_rel.weight` and optional `--q4k-to-q8`:**
   - Converts `*.attn_rel.weight` from `Q4_K` to `Q8_0` so `maya-ik2` can fuse `attn_{q,k,v,rel,gate}`.
   - With `--q4k-to-q8`, converts remaining `Q4_K` tensors to `Q8_0` for Maya `v1.1.75`.

All other tensor types (`NVFP4`, `Q8_0`, `Q6_K`, `F32`, `F16`, `BF16`, and `Q4_K` experts without `--q4k-to-q8`) are copied byte-for-byte.

## Minimal `maya-ik2` config (with optional CPU vision)

```json
{
  "exe": "/opt/maya/build/maya-ik2",
  "cwd": "/opt/maya",
  "args": [
    "--model",
    "/models/Tess-4.5-Inkling-2-Mini-NVFP4-maya.gguf",
    "--max-context",
    "262144"
  ],
  "env": {
    "IK2_KV": "fp8",
    "IK2_GATE_TILE": "64",
    "IK2_GATE_BF16": "1",
    "IK2_Q8_UNROLL": "1",
    "IK2_BATCH_PREFILL": "1",
    "IK2_STATS": "1"
  },
  "tokenizer": "/data/ik2/tokenizer",
  "model_name": "tess-4.5-26b-a3b-nvfp4-maya",
  "gpu": [0],
  "sampling": {
    "temperature": 1.0,
    "top_p": 1.0
  },
  "vision": {
    "exe": "/opt/maya/build-vision/bin/maya-vision",
    "mmproj": "/models/mmproj-Tess-4.5-Inkling-2-Mini-BF16.gguf",
    "model": "/models/Tess-4.5-Inkling-2-Mini-NVFP4-maya.gguf",
    "gpu": false,
    "resident": true,
    "threads": 16,
    "max_tokens": 4096
  },
  "reasoning_effort": "high",
  "log": "/tmp/ik2-engine.log"
}
```

**Notes on vision and speculative drafters:**

- **Vision (`mmproj`):** Include `"model"` inside `"vision"` explicitly — Maya `v1.1.75` returns HTTP 400 on image requests when `vision.model` is omitted. Bundled Inkling 2 Mini BF16 `mmproj` files match stock `mmproj-BF16.gguf` (422/422 tensors) and work directly.
- **Speculative drafter (`dspark`):** Some newer rolled releases bundle a 58-tensor DFlash drafter (`dflash.has_markov_context=true`, tensors such as `markov_w2`, `ctx_mix`, `ctx_norm`) without `dspark_hidden_out.weight`. `maya-ik2` `v1.1.75` and `v1.1.83` reject that drafter layout unmodified, so omit `--draft` until Maya adds support.

## Verified conversions and runs

All numbers below are short benchmarks and long-prefill fit checks, not multi-turn agent-run rates.

| Source checkpoint | Mode | Output size | Hardware & Maya build | Verified fit & speed |
| --- | --- | --- | --- | --- |
| `migtissera/Tess-4.5-26B-A3B-GGUF` (NVFP4, `1dfcd882`) | Default (0 re-quant) | `17.63 GB` (744 -> 734 tensors, `88.6 s`) | Tesla V100 32 GB, `maya-ik2` `v1.1.75` (262K FP8 KV + CPU vision) | `22.4 GB` VRAM used (`10.1 GB` free); `58.2 tok/s` think-on, `76.8 tok/s` think-off short probes; `0.40 s` CPU vision |
| `nokeepai/Inkling-2-Mini-Unbound-GGUF` v3 (`Q4_K_M`, `accd51aa`) | Default (native `Q4_K` experts) | `19.32 GB` | RTX 3090 24 GB, `maya-ik2` `v1.1.83` (131K FP8 KV + CPU vision) | `114,432`-tok prompt fit: `22.2 GB` peak (`1.9 GB` free), `1,765 tok/s` prefill (`64.8 s` TTFT), `76.9 tok/s` long decode, `85–115 tok/s` short probes |
| `nokeepai/Inkling-2-Mini-Unbound-GGUF` v3 (`Q4_K_M`, `accd51aa`) | `--q4k-to-q8` | `27.71 GB` | Tesla V100 32 GB, `maya-ik2` `v1.1.75` (131K FP8 KV + CPU vision) | `114,432`-tok prompt fit: `30.0 GB` peak (`2.5 GB` free), `681 tok/s` prefill (`168.0 s` TTFT), `62.3 tok/s` long decode, `68–75 tok/s` short probes |

## License

This recipe and converter script are released under the repository's MIT License. Converted weights remain under their upstream model licenses.
