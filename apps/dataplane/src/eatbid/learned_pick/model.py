"""모듈 책임: 주의 가중 기억 모형(K2, 23→64→64→1 다층 퍼셉트론)의 가중치 파일(npz) 형식과 numpy 추론을 소유한다.

대상 공고가 업체 기억 공고마다 짝 특징 23개로 무게(softmax)를 매기고, 기억 곡선들을 그 무게로 평균해 대상 공고의 자리
곡선을 낸다(연구 `shelf/attn.py`). 짝 특징은 연구처럼 float32로 만든다 — 차이·절댓값·나눗셈은 IEEE 연산이라 torch와
비트까지 같다. 다층 퍼셉트론과 가중 평균은 float64로 계산한다. torch는 float32 BLAS로 계산했으므로 마지막 자리(1e-7 안팎)는
어느 쪽이든 같을 수 없고, float64가 참값에 더 가깝다. 고른 칸이 그 차이로 갈리는지는 대조 도구가 공고마다 1·2등 칸 차이로 잰다.

npz 형식(`FORMAT`): 키는 torch state_dict 이름 그대로 `net.0.weight`(64×23)·`net.0.bias`·`net.2.weight`(64×64)·
`net.2.bias`·`net.4.weight`(1×64)·`net.4.bias`(1) float32, 그리고 `lambda` float64 스칼라와 `format` 문자열이다. 압축 없이
날짜를 1980-01-01로 고정해 쓰므로 같은 가중치는 같은 바이트(같은 sha256)가 된다.
"""

from __future__ import annotations

import hashlib
import io
import math
import zipfile
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np
import numpy.typing as npt

FORMAT = "eatbid.learned-pick.k2/1"
LAYER_KEYS = (
    "net.0.weight",
    "net.0.bias",
    "net.2.weight",
    "net.2.bias",
    "net.4.weight",
    "net.4.bias",
)
PAIR_FEATURES = (
    "same_org",
    "same_area",
    "same_sgg",
    "same_award",
    "same_ppm",
    "same_item",
    "same_weekday",
    "dlogbase",
    "abs_dlogbase",
    "dhour",
    "dlead",
    "months_ago",
    "dexpn",
    "mem_n_vs_tgt_expn",
    "dbase_ratio",
    "tgt_log_expn",
    "tgt_logbase",
    "log_nmem",
)
CATEGORICAL_KEYS = ("org", "area", "sgg", "award", "ppm", "item")
FEAT_KEYS = (
    "org",
    "area",
    "sgg",
    "award",
    "ppm",
    "item",
    "weekday",
    "logbase",
    "hour",
    "lead",
    "month",
    "log_expn",
    "base_ratio",
)
MEM_KEYS = (*FEAT_KEYS, "log_nbids")
_ZIP_DATE = (1980, 1, 1, 0, 0, 0)


class ModelFormatError(ValueError):
    """가중치 파일이 이 형식(키·모양·자료형)과 다르다. 추측으로 읽지 않고 멈춘다."""


@dataclass(frozen=True, slots=True)
class AttentionWeights:
    layers: Mapping[str, npt.NDArray[np.float32]]
    mix: float  # λ: B0 곡선과 모형 곡선을 섞는 몫. 1이면 모형 곡선 그대로다.

    @property
    def n_in(self) -> int:
        return int(self.layers["net.0.weight"].shape[1])

    @property
    def hidden(self) -> int:
        return int(self.layers["net.0.weight"].shape[0])


def _array_bytes(array: npt.NDArray[np.generic]) -> bytes:
    buffer = io.BytesIO()
    np.lib.format.write_array(buffer, np.asarray(array), allow_pickle=False)
    return buffer.getvalue()


def dump_weights(weights: AttentionWeights) -> bytes:
    """같은 가중치면 같은 바이트가 나오게 npz를 쓴다(압축 없음, 날짜 고정, 키 순서 고정)."""
    _check_layers(weights.layers)
    entries: list[tuple[str, npt.NDArray[np.generic]]] = [
        ("format", np.array(FORMAT)),
        *(
            (key, np.asarray(weights.layers[key], dtype=np.float32))
            for key in LAYER_KEYS
        ),
        ("lambda", np.array(weights.mix, dtype=np.float64)),
    ]
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_STORED) as archive:
        for name, array in entries:
            info = zipfile.ZipInfo(f"{name}.npy", date_time=_ZIP_DATE)
            info.compress_type = zipfile.ZIP_STORED
            # 만든 시스템 칸은 기본값이 플랫폼마다 다르다(Windows 0, 리눅스 3). 고정하지 않으면 같은 가중치가 learn 이미지에서
            # 다른 sha256을 내 연구 동결본(Windows에서 만듦)과 견줄 수 없다(#284 CI 실측).
            info.create_system = 0
            info.external_attr = 0o644 << 16
            archive.writestr(info, _array_bytes(array))
    return buffer.getvalue()


def load_weights(payload: bytes) -> AttentionWeights:
    with np.load(io.BytesIO(payload), allow_pickle=False) as archive:
        names = set(archive.files)
        expected = {"format", "lambda", *LAYER_KEYS}
        if names != expected:
            raise ModelFormatError(f"npz 키가 다르다: {sorted(names ^ expected)}")
        if str(archive["format"]) != FORMAT:
            raise ModelFormatError(f"npz 형식이 다르다: {archive['format']}")
        layers = {key: np.asarray(archive[key]) for key in LAYER_KEYS}
        mix = float(np.asarray(archive["lambda"]))
    _check_layers(layers)
    if not math.isfinite(mix) or not 0.0 <= mix <= 1.0:
        raise ModelFormatError(f"λ가 0~1 밖이다: {mix}")
    return AttentionWeights(layers=layers, mix=mix)


def weights_sha256(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def _check_layers(layers: Mapping[str, npt.NDArray[np.generic]]) -> None:
    for key in LAYER_KEYS:
        if key not in layers or np.asarray(layers[key]).dtype != np.float32:
            raise ModelFormatError(f"{key}가 없거나 float32가 아니다")
    hidden, n_in = layers["net.0.weight"].shape
    shapes = {
        "net.0.bias": (hidden,),
        "net.2.weight": (hidden, hidden),
        "net.2.bias": (hidden,),
        "net.4.weight": (1, hidden),
        "net.4.bias": (1,),
    }
    for key, shape in shapes.items():
        if tuple(layers[key].shape) != shape:
            raise ModelFormatError(f"{key} 모양 {layers[key].shape}이 {shape}가 아니다")
    if n_in != len(PAIR_FEATURES) + 5:
        raise ModelFormatError(f"입력 수 {n_in}이 K2(짝 특징 18 + 겹침 5)와 다르다")


def _f32(features: Mapping[str, npt.NDArray[np.generic]], key: str) -> npt.NDArray[Any]:
    value = np.asarray(features[key])
    return (
        value.astype(np.int64) if key in CATEGORICAL_KEYS else value.astype(np.float32)
    )


def pair_features(
    target: Mapping[str, npt.NDArray[np.generic]],
    memory: Mapping[str, npt.NDArray[np.generic]],
    n_memory: int,
    extra: npt.NDArray[np.float32],
) -> npt.NDArray[np.float32]:
    """대상 (T) × 기억 (M) → (T, M, 23) float32. 연구 `pair_tensor`와 같은 열 순서·같은 float32 연산이다."""
    tgt = {k: _f32(target, k) for k in FEAT_KEYS}
    mem = {k: _f32(memory, k) for k in MEM_KEYS}

    def eq(key: str) -> npt.NDArray[np.float32]:
        return (tgt[key][:, None] == mem[key][None, :]).astype(np.float32)

    tl, ml = tgt["logbase"][:, None], mem["logbase"][None, :]
    th, mh = tgt["hour"][:, None], mem["hour"][None, :]
    tld, mld = tgt["lead"][:, None], mem["lead"][None, :]
    known_h = (th >= 0) & (mh >= 0)
    known_l = (tld >= 0) & (mld >= 0)
    te = tgt["log_expn"][:, None]
    shape = (len(tgt["logbase"]), len(mem["logbase"]))
    lognm = np.log(np.maximum(np.float32(n_memory), np.float32(1))) - np.float32(5.0)
    columns = [
        eq("org"),
        eq("area"),
        eq("sgg"),
        eq("award"),
        eq("ppm"),
        eq("item"),
        eq("weekday"),
        tl - ml,
        np.abs(tl - ml),
        np.where(known_h, np.abs(th - mh) / np.float32(6.0), np.float32(-1.0)),
        np.where(
            known_l, np.clip(tld - mld, -10, 10) / np.float32(5.0), np.float32(0.0)
        ),
        (tgt["month"][:, None] - mem["month"][None, :]) - np.float32(2.0),
        te - mem["log_expn"][None, :],
        mem["log_nbids"][None, :] - te,
        tgt["base_ratio"][:, None] - mem["base_ratio"][None, :],
        te - np.float32(3.5),
        tl - np.float32(15.0),
        np.full(shape, lognm, dtype=np.float32),
    ]
    stacked = np.stack(
        [np.broadcast_to(c, shape).astype(np.float32) for c in columns], axis=-1
    )
    return np.concatenate([stacked, extra.astype(np.float32)], axis=-1)


_erf = np.frompyfunc(math.erf, 1, 1)


def _gelu(x: npt.NDArray[np.float64]) -> npt.NDArray[np.float64]:
    # torch `nn.GELU()`의 기본(erf) 꼴이다. tanh 근사가 아니다.
    return 0.5 * x * (1.0 + np.asarray(_erf(x / math.sqrt(2.0)), dtype=np.float64))


def attention_weights(
    weights: AttentionWeights, pairs: npt.NDArray[np.float32]
) -> npt.NDArray[np.float64]:
    """(T, M, 23) 짝 특징 → (T, M) 주의 무게. 대상 공고마다 기억 공고에 매긴 무게이고 합이 1이다."""
    layers = {k: np.asarray(v, dtype=np.float64) for k, v in weights.layers.items()}
    x = pairs.astype(np.float64)
    # BLAS를 거치지 않는 einsum이라 덧셈 순서가 기계마다 같다(로컬 대조와 운영 값이 같은 계산에서 나온다).
    h = (
        np.einsum("tmi,oi->tmo", x, layers["net.0.weight"], optimize=False)
        + layers["net.0.bias"]
    )
    h = _gelu(h)
    h = (
        np.einsum("tmi,oi->tmo", h, layers["net.2.weight"], optimize=False)
        + layers["net.2.bias"]
    )
    h = _gelu(h)
    logits = (
        np.einsum("tmi,oi->tmo", h, layers["net.4.weight"], optimize=False)[..., 0]
        + layers["net.4.bias"][0]
    )
    logits = logits - logits.max(axis=1, keepdims=True)
    w = np.exp(logits)
    return np.asarray(w / w.sum(axis=1, keepdims=True), dtype=np.float64)


def predict_curves(
    attention: npt.NDArray[np.float64], curves: npt.NDArray[np.float64]
) -> npt.NDArray[np.float64]:
    """(T, M) 주의 무게와 (M, 241) 기억 곡선 → (T, 241) 예측 자리 곡선(기억 곡선들의 볼록 결합)."""
    # torch는 기억 곡선을 float32로 올려 평균했다. 같은 입력을 쓰려고 float32로 한 번 내린 값을 평균한다.
    c32 = curves.astype(np.float32).astype(np.float64)
    return np.einsum("tm,mg->tg", attention, c32, optimize=False)
