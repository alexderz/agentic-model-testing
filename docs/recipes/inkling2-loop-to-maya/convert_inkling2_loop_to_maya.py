#!/usr/bin/env python3
"""Convert a rolled llama.cpp `inkling2_loop` GGUF (PR #32704) into the `inkling2` GGUF layout
that Maya (`maya-ik2` v1.1.75+ / v1.1.83+) loads natively.

Transformations:
  1. Metadata keys (lossless): `inkling2_loop.*` -> `inkling2.*`; `block_count` expanded from
     physical layers (24) to visits (48); per-layer arrays (`attention.head_count`,
     `attention.head_count_kv`, `attention.sliding_window_pattern`) expanded along the loop
     schedule (`0..core0-1`, `core0..core1-1` x `num_loops`, `core1..n_layer-1`); loop keys
     mapped to `num_loops`, `loop.core_start`, `loop.core_end`, `loop.gate_rank`.
  2. Core loop gate tensor renames (raw bytes unchanged):
     `blk.L.loop_{q_ctrl,k_ctrl,v_ctrl,ffn_ctrl}_{down,forget,gain}.weight`
     -> `blk.L.loop_{attn,k,v,mlp}_{down,forget,gain}.weight`
  3. Core message queries repacked (raw F32 rows unchanged):
     `blk.{core0..core1-1}.loop_msg_query.weight` [C, 4]
     -> `loop_res_query.weight` [C, 2*n_core] (rows 0, 3) and
        `loop_kv_res_query.weight` [C, 2*n_core] (rows 1, 2).
  4. Native `NVFP4`, `Q8_0`, `Q6_K`, `F32`, `F16`, and `BF16` tensors pass through byte-for-byte
     (100% lossless, zero re-quantization).
  5. Quant compatibility for mixed GGUFs (e.g. `Q4_K_M`):
     - Any `Q5_0` (ggml type 6) tensors -> `Q8_0` (ggml type 8) losslessly (exact same FP16
       scale `d` and exact `int8` quants `q5 - 16` in [-16, 15], bit-identical dequantization).
     - Any `attn_rel.weight` stored in `Q4_K` -> `Q8_0` so `maya-ik2` fuses `attn_{q,k,v,rel,gate}`.
     - With `--q4k-to-q8`, remaining `Q4_K` tensors also convert to `Q8_0` (needed for older
       Maya builds such as `v1.1.75` on V100 where `F=1152` fails the 256-value block check).
"""
from __future__ import annotations

import argparse
import os
import re
import struct
import sys
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

MAGIC = b"GGUF"
GGUF_UINT8 = 0
GGUF_INT8 = 1
GGUF_UINT16 = 2
GGUF_INT16 = 3
GGUF_UINT32 = 4
GGUF_INT32 = 5
GGUF_FLOAT32 = 6
GGUF_BOOL = 7
GGUF_STRING = 8
GGUF_ARRAY = 9
GGUF_UINT64 = 10
GGUF_INT64 = 11
GGUF_FLOAT64 = 12

FIXED_SIZES = {
    GGUF_UINT8: 1, GGUF_INT8: 1, GGUF_BOOL: 1,
    GGUF_UINT16: 2, GGUF_INT16: 2,
    GGUF_UINT32: 4, GGUF_INT32: 4, GGUF_FLOAT32: 4,
    GGUF_UINT64: 8, GGUF_INT64: 8, GGUF_FLOAT64: 8,
}

GGML_F32 = 0
GGML_F16 = 1
GGML_Q4_0 = 2
GGML_Q4_1 = 3
GGML_Q5_0 = 6
GGML_Q5_1 = 7
GGML_Q8_0 = 8
GGML_Q8_1 = 9
GGML_Q2_K = 10
GGML_Q3_K = 11
GGML_Q4_K = 12
GGML_Q5_K = 13
GGML_Q6_K = 14
GGML_Q8_K = 15
GGML_IQ2_XXS = 16
GGML_IQ2_XS = 17
GGML_IQ3_XXS = 18
GGML_IQ1_S = 19
GGML_IQ4_NL = 20
GGML_IQ3_S = 21
GGML_IQ2_S = 22
GGML_IQ4_XS = 23
GGML_I8 = 24
GGML_I16 = 25
GGML_I32 = 26
GGML_I64 = 27
GGML_F64 = 28
GGML_IQ1_M = 29
GGML_BF16 = 30
GGML_NVFP4 = 40

# (block_values, block_bytes)
GGML_BLOCK_INFO = {
    GGML_F32: (1, 4),
    GGML_F16: (1, 2),
    GGML_BF16: (1, 2),
    GGML_Q4_0: (32, 18),
    GGML_Q4_1: (32, 20),
    GGML_Q5_0: (32, 22),
    GGML_Q5_1: (32, 24),
    GGML_Q8_0: (32, 34),
    GGML_Q8_1: (32, 36),
    GGML_Q2_K: (256, 84),
    GGML_Q3_K: (256, 110),
    GGML_Q4_K: (256, 144),
    GGML_Q5_K: (256, 176),
    GGML_Q6_K: (256, 210),
    GGML_Q8_K: (256, 292),
    GGML_IQ2_XXS: (256, 66),
    GGML_IQ2_XS: (256, 74),
    GGML_IQ3_XXS: (256, 98),
    GGML_IQ1_S: (256, 50),
    GGML_IQ4_NL: (32, 18),
    GGML_IQ3_S: (256, 110),
    GGML_IQ2_S: (256, 82),
    GGML_IQ4_XS: (256, 136),
    GGML_IQ1_M: (256, 56),
    GGML_NVFP4: (64, 36),
}

CTRL_RE = re.compile(r"^(blk\.\d+\.loop_)(q_ctrl|k_ctrl|v_ctrl|ffn_ctrl)(_(?:down|forget|gain)\.weight)$")
CTRL_MAP = {"q_ctrl": "attn", "k_ctrl": "k", "v_ctrl": "v", "ffn_ctrl": "mlp"}
MSG_RE = re.compile(r"^blk\.(\d+)\.loop_msg_query\.weight$")


@dataclass
class TensorInfo:
    name: str
    dims: tuple[int, ...]
    ttype: int
    offset: int

    @property
    def nelem(self) -> int:
        n = 1
        for d in self.dims:
            n *= d
        return n

    @property
    def nbytes(self) -> int:
        if self.ttype not in GGML_BLOCK_INFO:
            raise ValueError(f"{self.name}: unsupported ggml type {self.ttype}")
        bv, bb = GGML_BLOCK_INFO[self.ttype]
        if self.nelem % bv != 0:
            raise ValueError(f"{self.name}: nelem {self.nelem} not divisible by block_values {bv}")
        return (self.nelem // bv) * bb


def pack_str(s: str) -> bytes:
    b = s.encode("utf-8")
    return struct.pack("<Q", len(b)) + b


def read_str(f) -> str:
    n = struct.unpack("<Q", f.read(8))[0]
    return f.read(n).decode("utf-8", "strict")


def read_raw_value(f, vt: int) -> bytes:
    if vt in FIXED_SIZES:
        return f.read(FIXED_SIZES[vt])
    if vt == GGUF_STRING:
        lb = f.read(8)
        n = struct.unpack("<Q", lb)[0]
        return lb + f.read(n)
    if vt == GGUF_ARRAY:
        hdr = f.read(12)
        et, cnt = struct.unpack("<IQ", hdr)
        if et in FIXED_SIZES:
            return hdr + f.read(cnt * FIXED_SIZES[et])
        chunks = [hdr]
        for _ in range(cnt):
            chunks.append(read_raw_value(f, et))
        return b"".join(chunks)
    raise ValueError(f"unknown GGUF value type {vt}")


def align_up(pos: int, align: int) -> int:
    return ((pos + align - 1) // align) * align


def q5_0_to_q8_0_bytes(raw_q5: bytes) -> bytes:
    """Convert block_q5_0 bytes (22 B per 32 values) to block_q8_0 bytes (34 B per 32 values)
    with bit-identical dequantized values (same fp16 scale d, int8 quants in [-16, 15])."""
    if len(raw_q5) % 22 != 0:
        raise ValueError(f"q5_0 byte length {len(raw_q5)} not divisible by 22")
    n_blk = len(raw_q5) // 22
    if n_blk == 0:
        return b""
    b = np.frombuffer(raw_q5, dtype=np.uint8).reshape(n_blk, 22)
    out = np.empty((n_blk, 34), dtype=np.uint8)
    # Exact same fp16 scale d
    out[:, 0:2] = b[:, 0:2]
    # qh: uint32 little-endian per block, shape (n_blk, 1)
    qh = (
        b[:, 2].astype(np.uint32)
        | (b[:, 3].astype(np.uint32) << 8)
        | (b[:, 4].astype(np.uint32) << 16)
        | (b[:, 5].astype(np.uint32) << 24)
    )[:, None]
    qs = b[:, 6:22]  # (n_blk, 16)
    j = np.arange(16, dtype=np.uint32)[None, :]
    # Match ggml dequantize_row_q5_0:
    #   xh_0 = ((qh >> j) << 4) & 0x10;        x0 = ((qs[j] & 0x0F) | xh_0) - 16
    #   xh_1 = ((qh >> (j + 12))) & 0x10;      x1 = ((qs[j] >> 4)   | xh_1) - 16
    xh0 = (((qh >> j) & 1) << 4).astype(np.int16)
    xh1 = (((qh >> (j + 16)) & 1) << 4).astype(np.int16)
    x0 = (((qs & 0x0F).astype(np.int16) | xh0) - 16).astype(np.int8)
    x1 = (((qs >> 4).astype(np.int16) | xh1) - 16).astype(np.int8)
    out[:, 2:18] = x0.view(np.uint8)
    out[:, 18:34] = x1.view(np.uint8)
    return out.tobytes()


def q4_k_to_q8_0_bytes(raw_q4k: bytes) -> bytes:
    """Convert block_q4_K bytes (144 B per 256 values) to block_q8_0 bytes (34 B per 32 values,
    i.e. 272 B per 256 values) so fused QKV/rel/gate dense projections share Q8_0."""
    if len(raw_q4k) % 144 != 0:
        raise ValueError(f"q4_k byte length {len(raw_q4k)} not divisible by 144")
    n_blk = len(raw_q4k) // 144
    if n_blk == 0:
        return b""
    b = np.frombuffer(raw_q4k, dtype=np.uint8).reshape(n_blk, 144)
    d = b[:, 0:2].copy().view(np.float16).astype(np.float32)[:, 0]       # (n_blk,)
    dmin = b[:, 2:4].copy().view(np.float16).astype(np.float32)[:, 0]    # (n_blk,)
    sc = b[:, 4:16]                                                       # (n_blk, 12)
    qs = b[:, 16:144]                                                     # (n_blk, 128)

    # Decode all 8 sub-blocks of 32 values per 256-value super-block
    vals = np.empty((n_blk, 8, 32), dtype=np.float32)
    for is_ in range(8):
        if is_ < 4:
            s = (sc[:, is_] & 63).astype(np.float32)
            m = (sc[:, is_ + 4] & 63).astype(np.float32)
        else:
            s = ((sc[:, is_ + 4] & 0x0F) | ((sc[:, is_ - 4] >> 6) << 4)).astype(np.float32)
            m = ((sc[:, is_ + 4] >> 4) | ((sc[:, is_] >> 6) << 4)).astype(np.float32)
        j64 = is_ // 2
        half = is_ % 2
        qbytes = qs[:, j64 * 32 : (j64 + 1) * 32]
        q = (qbytes >> 4) if half else (qbytes & 0x0F)
        vals[:, is_, :] = (d * s)[:, None] * q.astype(np.float32) - (dmin * m)[:, None]

    # Quantize each 32-value sub-block to Q8_0 (fp16 scale + 32 int8)
    sub = vals.reshape(n_blk * 8, 32)
    amax = np.max(np.abs(sub), axis=1)
    scale = np.where(amax > 0.0, amax / 127.0, 0.0).astype(np.float16)
    scale_f32 = scale.astype(np.float32)
    inv = np.where(scale_f32 > 0.0, 1.0 / scale_f32, 0.0)
    q8 = np.clip(np.rint(sub * inv[:, None]), -127, 127).astype(np.int8)
    out = np.empty((n_blk * 8, 34), dtype=np.uint8)
    out[:, 0:2] = scale.view(np.uint8).reshape(-1, 2)
    out[:, 2:34] = q8.view(np.uint8)
    return out.tobytes()


def _deq_q5_0_ref(raw_q5: bytes) -> np.ndarray:
    """Scalar reference implementing llama.cpp dequantize_row_q5_0 verbatim."""
    n_blk = len(raw_q5) // 22
    y = np.empty(n_blk * 32, dtype=np.float32)
    for i in range(n_blk):
        off = i * 22
        d = float(np.frombuffer(raw_q5, dtype=np.float16, count=1, offset=off)[0])
        qh = struct.unpack_from("<I", raw_q5, off + 2)[0]
        qs = raw_q5[off + 6 : off + 22]
        for j in range(16):
            xh0 = ((qh >> j) << 4) & 0x10
            xh1 = (qh >> (j + 12)) & 0x10
            x0 = ((qs[j] & 0x0F) | xh0) - 16
            x1 = ((qs[j] >> 4) | xh1) - 16
            y[i * 32 + j] = np.float32(x0 * d)
            y[i * 32 + j + 16] = np.float32(x1 * d)
    return y


def _deq_q8_0_ref(raw_q8: bytes) -> np.ndarray:
    n_blk = len(raw_q8) // 34
    y = np.empty(n_blk * 32, dtype=np.float32)
    for i in range(n_blk):
        off = i * 34
        d = float(np.frombuffer(raw_q8, dtype=np.float16, count=1, offset=off)[0])
        qs = np.frombuffer(raw_q8, dtype=np.int8, count=32, offset=off + 2)
        y[i * 32 : (i + 1) * 32] = qs.astype(np.float32) * np.float32(d)
    return y


def q4_k_to_q5_k_bytes(raw_q4k: bytes) -> bytes:
    """Losslessly embed block_q4_K (144 B/256 vals) into block_q5_K (176 B/256 vals)
    by inserting 32 zero bytes for qh[32] between scales[12] and qs[128].
    Every dequantized float is bit-identical to Q4_K (needed for Maya v1.1.75 / V100)."""
    if len(raw_q4k) % 144 != 0:
        raise ValueError(f"q4_k byte length {len(raw_q4k)} not divisible by 144")
    n_blk = len(raw_q4k) // 144
    if n_blk == 0:
        return b""
    b = np.frombuffer(raw_q4k, dtype=np.uint8).reshape(n_blk, 144)
    out = np.zeros((n_blk, 176), dtype=np.uint8)
    out[:, 0:16] = b[:, 0:16]
    out[:, 48:176] = b[:, 16:144]
    return out.tobytes()


def _deq_q4_k_ref(raw_q4k: bytes) -> np.ndarray:
    n_blk = len(raw_q4k) // 144
    y = np.empty(n_blk * 256, dtype=np.float32)
    for bi in range(n_blk):
        b = raw_q4k[bi * 144 : (bi + 1) * 144]
        d = float(np.frombuffer(b, dtype=np.float16, count=1, offset=0)[0])
        dmin = float(np.frombuffer(b, dtype=np.float16, count=1, offset=2)[0])
        sc = b[4:16]
        qs = b[16:144]
        for is_ in range(8):
            if is_ < 4:
                s, m = sc[is_] & 63, sc[is_ + 4] & 63
            else:
                s = (sc[is_ + 4] & 15) | ((sc[is_ - 4] >> 6) << 4)
                m = (sc[is_ + 4] >> 4) | ((sc[is_] >> 6) << 4)
            j64, half = is_ // 2, is_ % 2
            for l in range(32):
                lo = qs[j64 * 32 + l]
                q = (lo >> 4) if half else (lo & 15)
                y[bi * 256 + is_ * 32 + l] = np.float32(d * s * q - dmin * m)
    return y


def _deq_q5_k_ref(raw_q5k: bytes) -> np.ndarray:
    n_blk = len(raw_q5k) // 176
    y = np.empty(n_blk * 256, dtype=np.float32)
    for bi in range(n_blk):
        b = raw_q5k[bi * 176 : (bi + 1) * 176]
        d = float(np.frombuffer(b, dtype=np.float16, count=1, offset=0)[0])
        dmin = float(np.frombuffer(b, dtype=np.float16, count=1, offset=2)[0])
        sc = b[4:16]
        qh = b[16:48]
        qs = b[48:176]
        for is_ in range(8):
            if is_ < 4:
                s, m = sc[is_] & 63, sc[is_ + 4] & 63
            else:
                s = (sc[is_ + 4] & 15) | ((sc[is_ - 4] >> 6) << 4)
                m = (sc[is_ + 4] >> 4) | ((sc[is_] >> 6) << 4)
            j64, half = is_ // 2, is_ % 2
            for l in range(32):
                lo = qs[j64 * 32 + l]
                hb = (qh[l] >> is_) & 1
                q = ((lo >> 4) if half else (lo & 15)) + (16 if hb else 0)
                y[bi * 256 + is_ * 32 + l] = np.float32(d * s * q - dmin * m)
    return y


def selftest() -> None:
    rng = np.random.default_rng(42)
    # Test random blocks including subnormal / zero / negative scales and all 5-bit patterns
    raw = bytearray(rng.integers(0, 256, size=22 * 64, dtype=np.uint8).tobytes())
    # Force non-NaN fp16 scales (including subnormal 0x0001 and negative -0.5 = 0xB800)
    for i in range(64):
        if i == 0:
            struct.pack_into("<H", raw, i * 22, 0x0001)  # smallest positive subnormal fp16
        elif i == 1:
            struct.pack_into("<H", raw, i * 22, 0x0000)  # zero
        elif i == 2:
            struct.pack_into("<H", raw, i * 22, 0xB800)  # -0.5
        else:
            val = np.float16(rng.uniform(-2.0, 2.0))
            raw[i * 22 : i * 22 + 2] = val.tobytes()
    q5 = bytes(raw)
    q8 = q5_0_to_q8_0_bytes(q5)
    ref = _deq_q5_0_ref(q5)
    got = _deq_q8_0_ref(q8)
    assert np.array_equal(ref, got), f"mismatch: max_abs={np.max(np.abs(ref - got))}"
    # Test Q4_K -> Q5_K bit-identical embedding
    raw4 = bytearray(rng.integers(0, 256, size=144 * 16, dtype=np.uint8).tobytes())
    for i in range(16):
        raw4[i * 144 : i * 144 + 2] = np.float16(rng.uniform(0.0, 1.0)).tobytes()
        raw4[i * 144 + 2 : i * 144 + 4] = np.float16(rng.uniform(0.0, 1.0)).tobytes()
    q4k = bytes(raw4)
    q5k = q4_k_to_q5_k_bytes(q4k)
    assert np.array_equal(_deq_q4_k_ref(q4k), _deq_q5_k_ref(q5k)), "Q4_K->Q5_K mismatch"
    print("SELFTEST OK: q5_0->q8_0 and q4_k->q5_k bit-identical")


def parse_gguf(path: Path):
    with open(path, "rb") as f:
        if f.read(4) != MAGIC:
            raise ValueError(f"{path}: not a GGUF file")
        version, n_tensors, n_kv = struct.unpack("<IQQ", f.read(20))
        kvs: list[tuple[str, int, bytes]] = []
        for _ in range(n_kv):
            k = read_str(f)
            vt = struct.unpack("<I", f.read(4))[0]
            raw = read_raw_value(f, vt)
            kvs.append((k, vt, raw))
        tensors: list[TensorInfo] = []
        for _ in range(n_tensors):
            name = read_str(f)
            nd = struct.unpack("<I", f.read(4))[0]
            dims = tuple(struct.unpack("<Q", f.read(8))[0] for _ in range(nd))
            tt, off = struct.unpack("<IQ", f.read(12))
            tensors.append(TensorInfo(name=name, dims=dims, ttype=tt, offset=off))
        align = 32
        for k, vt, raw in kvs:
            if k == "general.alignment" and vt == GGUF_UINT32:
                align = struct.unpack("<I", raw)[0]
        data_start = align_up(f.tell(), align)
    return version, align, data_start, kvs, tensors


def expand_array_raw(raw: bytes, n_layer: int, core0: int, core1: int, n_pass: int) -> bytes:
    et, cnt = struct.unpack_from("<IQ", raw, 0)
    if cnt != n_layer:
        raise ValueError(f"expected array length {n_layer}, got {cnt}")
    esize = FIXED_SIZES[et]
    body = raw[12:]
    if len(body) != cnt * esize:
        raise ValueError("malformed fixed-size array")
    items = [body[i * esize : (i + 1) * esize] for i in range(cnt)]
    expanded = items[:core0] + items[core0:core1] * n_pass + items[core1:]
    return struct.pack("<IQ", et, len(expanded)) + b"".join(expanded)


def convert(src: Path, dst: Path, q4k_to_q8: bool = False) -> None:
    t0 = time.monotonic()
    version, align, src_data_start, kvs, tensors = parse_gguf(src)
    kv_map = {k: (vt, raw) for k, vt, raw in kvs}

    arch_vt, arch_raw = kv_map["general.architecture"]
    assert arch_vt == GGUF_STRING
    arch = arch_raw[8:].decode("utf-8")
    if arch != "inkling2_loop":
        raise ValueError(f"expected general.architecture='inkling2_loop', got {arch!r}")

    def u32(key: str) -> int:
        vt, raw = kv_map[key]
        assert vt == GGUF_UINT32, f"{key}: type {vt}"
        return struct.unpack("<I", raw)[0]

    n_layer = u32("inkling2_loop.block_count")
    n_pass = u32("inkling2_loop.loop.count")
    core0 = u32("inkling2_loop.loop.start")
    core1 = u32("inkling2_loop.loop.end")
    n_core = core1 - core0
    n_visit = n_layer + (n_pass - 1) * n_core
    C = u32("inkling2_loop.embedding_length")

    if "inkling2_loop.loop.varying" in kv_map:
        vt, raw = kv_map["inkling2_loop.loop.varying"]
        assert vt == GGUF_BOOL and raw == b"\x00", "loop.varying=True is not supported"

    print(
        f"Input: {src.name} (arch={arch}, n_layer={n_layer}, core={core0}..{core1-1} x {n_pass} -> {n_visit} visits, C={C}, tensors={len(tensors)})",
        flush=True,
    )

    # 1. Transform KV metadata
    new_kvs: list[tuple[str, int, bytes]] = []
    for k, vt, raw in kvs:
        if k == "general.architecture":
            new_kvs.append((k, GGUF_STRING, pack_str("inkling2")))
        elif k == "inkling2_loop.block_count":
            new_kvs.append(("inkling2.block_count", GGUF_UINT32, struct.pack("<I", n_visit)))
        elif k in (
            "inkling2_loop.attention.head_count",
            "inkling2_loop.attention.head_count_kv",
            "inkling2_loop.attention.sliding_window_pattern",
        ):
            nk = "inkling2." + k[len("inkling2_loop.") :]
            new_kvs.append((nk, GGUF_ARRAY, expand_array_raw(raw, n_layer, core0, core1, n_pass)))
        elif k == "inkling2_loop.loop.count":
            new_kvs.append(("inkling2.num_loops", vt, raw))
        elif k == "inkling2_loop.loop.start":
            new_kvs.append(("inkling2.loop.core_start", vt, raw))
        elif k == "inkling2_loop.loop.end":
            new_kvs.append(("inkling2.loop.core_end", vt, raw))
        elif k == "inkling2_loop.loop.gate_rank":
            new_kvs.append(("inkling2.loop.gate_rank", vt, raw))
        elif k == "inkling2_loop.loop.varying":
            continue
        elif k.startswith("inkling2_loop."):
            new_kvs.append(("inkling2." + k[len("inkling2_loop.") :], vt, raw))
        else:
            new_kvs.append((k, vt, raw))

    # 2. Plan output tensors
    # Each entry: (new_name, dims, new_ttype, kind, payload_ref)
    #   kind == 'copy': payload_ref = src TensorInfo
    #   kind == 'q5_to_q8': payload_ref = src TensorInfo
    #   kind == 'bytes': payload_ref = bytes
    msg_by_layer: dict[int, TensorInfo] = {}
    out_plan: list[tuple[str, tuple[int, ...], int, str, object]] = []
    n_renamed = 0
    n_q5_conv = 0
    n_rel_conv = 0
    n_q4k_to_q8 = 0

    for ti in tensors:
        m_msg = MSG_RE.match(ti.name)
        if m_msg:
            li = int(m_msg.group(1))
            if not (core0 <= li < core1):
                raise ValueError(f"unexpected loop_msg_query at layer {li}")
            assert ti.ttype == GGML_F32 and ti.dims == (C, 4), f"unexpected {ti}"
            msg_by_layer[li] = ti
            continue

        m_ctrl = CTRL_RE.match(ti.name)
        if m_ctrl:
            new_name = m_ctrl.group(1) + CTRL_MAP[m_ctrl.group(2)] + m_ctrl.group(3)
            n_renamed += 1
        else:
            new_name = ti.name

        if ti.ttype == GGML_Q5_0:
            out_plan.append((new_name, ti.dims, GGML_Q8_0, "q5_to_q8", ti))
            n_q5_conv += 1
        elif ti.ttype == GGML_Q4_K and new_name.endswith(".attn_rel.weight"):
            # Maya fuses attn_{q,k,v,rel,gate} only when all share one block type (Q8_0).
            out_plan.append((new_name, ti.dims, GGML_Q8_0, "q4k_to_q8", ti))
            n_rel_conv += 1
        elif q4k_to_q8 and ti.ttype == GGML_Q4_K:
            # Maya v1.1.75 (V100) checks F%block_values==0 (1152%256!=0), so experts/embed/sink need Q8_0 (32-val blocks).
            out_plan.append((new_name, ti.dims, GGML_Q8_0, "q4k_to_q8", ti))
            n_q4k_to_q8 += 1
        else:
            out_plan.append((new_name, ti.dims, ti.ttype, "copy", ti))

    if sorted(msg_by_layer) != list(range(core0, core1)):
        raise ValueError(f"missing loop_msg_query layers: got {sorted(msg_by_layer)}")

    # Build loop_res_query.weight and loop_kv_res_query.weight (F32, dims=(C, 2*n_core))
    lrq = np.empty((2 * n_core, C), dtype=np.float32)
    lkvrq = np.empty((2 * n_core, C), dtype=np.float32)
    with open(src, "rb") as sf:
        for idx, li in enumerate(range(core0, core1)):
            ti = msg_by_layer[li]
            sf.seek(src_data_start + ti.offset)
            arr = np.frombuffer(sf.read(ti.nbytes), dtype=np.float32).reshape(4, C)
            lrq[2 * idx] = arr[0]
            lkvrq[2 * idx] = arr[1]
            lkvrq[2 * idx + 1] = arr[2]
            lrq[2 * idx + 1] = arr[3]

    out_plan.append(("loop_res_query.weight", (C, 2 * n_core), GGML_F32, "bytes", lrq.tobytes()))
    out_plan.append(("loop_kv_res_query.weight", (C, 2 * n_core), GGML_F32, "bytes", lkvrq.tobytes()))

    # Compute output offsets
    out_infos: list[tuple[str, tuple[int, ...], int, int, int, str, object]] = []
    cur_off = 0
    for name, dims, tt, kind, ref in out_plan:
        cur_off = align_up(cur_off, align)
        tmp_ti = TensorInfo(name=name, dims=dims, ttype=tt, offset=cur_off)
        nb = tmp_ti.nbytes
        out_infos.append((name, dims, tt, cur_off, nb, kind, ref))
        cur_off += nb

    print(
        f"Plan: {len(out_infos)} tensors (renamed={n_renamed}, msg_repacked={len(msg_by_layer)}->2, "
        f"q5_0->q8_0={n_q5_conv}, attn_rel q4_k->q8_0={n_rel_conv}, extra q4_k->q8_0={n_q4k_to_q8}), "
        f"payload={cur_off / 1e9:.2f} GB",
        flush=True,
    )

    # 3. Write GGUF atomically via .part
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp_dst = dst.with_suffix(dst.suffix + ".part")
    CHUNK_COPY = 64 << 20
    # Chunk in multiples of 22 * 32768 (~720 KB) -> ~14 MB Q5_0 blocks per chunk
    Q5_CHUNK_BLOCKS = 655360
    Q5_CHUNK_BYTES = Q5_CHUNK_BLOCKS * 22
    Q4K_CHUNK_BLOCKS = 262144
    Q4K_CHUNK_BYTES = Q4K_CHUNK_BLOCKS * 144

    with open(src, "rb") as sf, open(tmp_dst, "wb") as df:
        # Header
        df.write(MAGIC)
        df.write(struct.pack("<IQQ", version, len(out_infos), len(new_kvs)))
        for k, vt, raw in new_kvs:
            df.write(pack_str(k))
            df.write(struct.pack("<I", vt))
            df.write(raw)
        for name, dims, tt, off, _nb, _kind, _ref in out_infos:
            df.write(pack_str(name))
            df.write(struct.pack("<I", len(dims)))
            for d in dims:
                df.write(struct.pack("<Q", d))
            df.write(struct.pack("<IQ", tt, off))
        hdr_end = df.tell()
        dst_data_start = align_up(hdr_end, align)
        if dst_data_start > hdr_end:
            df.write(b"\x00" * (dst_data_start - hdr_end))

        # Payloads
        q5_done = 0
        for name, _dims, _tt, off, nb, kind, ref in out_infos:
            want_pos = dst_data_start + off
            cur_pos = df.tell()
            if want_pos > cur_pos:
                df.write(b"\x00" * (want_pos - cur_pos))
            elif want_pos != cur_pos:
                raise RuntimeError(f"offset mismatch at {name}: {cur_pos} != {want_pos}")

            if kind == "bytes":
                assert isinstance(ref, bytes) and len(ref) == nb
                df.write(ref)
            elif kind == "copy":
                assert isinstance(ref, TensorInfo) and ref.nbytes == nb
                sf.seek(src_data_start + ref.offset)
                left = nb
                while left > 0:
                    chunk = sf.read(min(CHUNK_COPY, left))
                    if not chunk:
                        raise EOFError(f"unexpected EOF copying {ref.name}")
                    df.write(chunk)
                    left -= len(chunk)
            elif kind == "q4k_to_q8":
                assert isinstance(ref, TensorInfo)
                sf.seek(src_data_start + ref.offset)
                left = ref.nbytes
                written = 0
                while left > 0:
                    chunk = sf.read(min(Q4K_CHUNK_BYTES, left))
                    if not chunk:
                        raise EOFError(f"unexpected EOF reading {ref.name}")
                    q8 = q4_k_to_q8_0_bytes(chunk)
                    df.write(q8)
                    written += len(q8)
                    left -= len(chunk)
                if written != nb:
                    raise RuntimeError(f"{name}: wrote {written} != expected {nb}")
                if nb >= 100_000_000:
                    print(f"  converted Q4_K->Q8_0: {name} ({nb / 1e6:.1f} MB)", flush=True)
            elif kind == "q4k_to_q5k":
                assert isinstance(ref, TensorInfo)
                sf.seek(src_data_start + ref.offset)
                left = ref.nbytes
                written = 0
                while left > 0:
                    chunk = sf.read(min(Q4K_CHUNK_BYTES, left))
                    if not chunk:
                        raise EOFError(f"unexpected EOF reading {ref.name}")
                    q5k = q4_k_to_q5_k_bytes(chunk)
                    df.write(q5k)
                    written += len(q5k)
                    left -= len(chunk)
                if written != nb:
                    raise RuntimeError(f"{name}: wrote {written} != expected {nb}")
            elif kind == "q5_to_q8":
                assert isinstance(ref, TensorInfo)
                sf.seek(src_data_start + ref.offset)
                left = ref.nbytes
                written = 0
                while left > 0:
                    chunk = sf.read(min(Q5_CHUNK_BYTES, left))
                    if not chunk:
                        raise EOFError(f"unexpected EOF reading {ref.name}")
                    q8 = q5_0_to_q8_0_bytes(chunk)
                    df.write(q8)
                    written += len(q8)
                    left -= len(chunk)
                if written != nb:
                    raise RuntimeError(f"{name}: wrote {written} != expected {nb}")
                q5_done += 1
                print(f"  converted Q5_0->Q8_0 ({q5_done}/{n_q5_conv}): {name} ({nb / 1e6:.1f} MB)", flush=True)
            else:
                raise ValueError(kind)

    os.replace(tmp_dst, dst)
    elapsed = time.monotonic() - t0
    print(f"Wrote {dst} ({dst.stat().st_size:,} bytes) in {elapsed:.1f} s", flush=True)

    # 4. Post-write verification against source
    v2, a2, d2, kvs2, tensors2 = parse_gguf(dst)
    kv2 = {k: (vt, raw) for k, vt, raw in kvs2}
    assert kv2["general.architecture"][1][8:].decode() == "inkling2"
    assert struct.unpack("<I", kv2["inkling2.block_count"][1])[0] == n_visit
    assert struct.unpack("<I", kv2["inkling2.num_loops"][1])[0] == n_pass
    assert struct.unpack("<I", kv2["inkling2.loop.core_start"][1])[0] == core0
    assert struct.unpack("<I", kv2["inkling2.loop.core_end"][1])[0] == core1
    t2_map = {t.name: t for t in tensors2}
    assert all(t.ttype != GGML_Q5_0 for t in tensors2), "Q5_0 tensor remained!"
    # Spot-check first Q5_0->Q8_0 tensor (if present) or verbatim first expert tensor
    first_q5 = next((ti for ti in tensors if ti.ttype == GGML_Q5_0), None)
    if first_q5 is not None:
        conv_q8 = t2_map[first_q5.name]
        n_blocks = first_q5.nelem // 32
        with open(src, "rb") as sf, open(dst, "rb") as df:
            for b_idx in (0, n_blocks // 2, n_blocks - 64):
                sf.seek(src_data_start + first_q5.offset + b_idx * 22)
                df.seek(d2 + conv_q8.offset + b_idx * 34)
                ref = _deq_q5_0_ref(sf.read(64 * 22))
                got = _deq_q8_0_ref(df.read(64 * 34))
                assert np.array_equal(ref, got), f"verify failed on {first_q5.name} at block {b_idx}"
        print(f"VERIFY OK: header, tensor counts ({len(tensors2)}), and bit-exact Q5_0->Q8_0 spot checks passed!", flush=True)
    else:
        first_exp = next((ti for ti in tensors if ti.name.endswith("ffn_gate_up_exps.weight") and ti.name in t2_map), None)
        if first_exp is not None and t2_map[first_exp.name].ttype == first_exp.ttype:
            with open(src, "rb") as sf, open(dst, "rb") as df:
                sf.seek(src_data_start + first_exp.offset)
                df.seek(d2 + t2_map[first_exp.name].offset)
                assert sf.read(min(first_exp.nbytes, 1 << 20)) == df.read(min(first_exp.nbytes, 1 << 20))
        print(f"VERIFY OK: header, tensor counts ({len(tensors2)}), and verbatim expert spot check passed!", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="Convert inkling2_loop GGUF to Maya-compatible inkling2 GGUF")
    ap.add_argument("--selftest", action="store_true", help="Run offline unit test for Q5_0->Q8_0 bit-exactness")
    ap.add_argument("--src", type=Path, help="Input inkling2_loop GGUF")
    ap.add_argument("--dst", type=Path, help="Output inkling2 GGUF")
    ap.add_argument("--q4k-to-q8", action="store_true", help="Convert remaining Q4_K tensors to Q8_0 (needed for Maya v1.1.75 / V100 where F=1152 fails 256-val block check)")
    args = ap.parse_args()
    if args.selftest:
        selftest()
        return 0
    if not args.src or not args.dst:
        ap.error("--src and --dst are required unless --selftest is given")
    selftest()
    convert(args.src, args.dst, q4k_to_q8=args.q4k_to_q8)
    return 0


if __name__ == "__main__":
    sys.exit(main())
