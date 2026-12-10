from __future__ import annotations

import io
import json
import zipfile
from decimal import Decimal

import numpy as np
import pytest

from eatbid.learned_pick.model import (
    FORMAT,
    LAYER_KEYS,
    AttentionWeights,
    ModelFormatError,
    dump_weights,
    load_weights,
    weights_sha256,
)
from eatbid.learned_pick.model_import import ModelImportError, frozen_model, model_row


def _random_weights(seed: int = 3, mix: float = 0.5) -> AttentionWeights:
    rng = np.random.default_rng(seed)
    shapes = {
        "net.0.weight": (64, 23),
        "net.0.bias": (64,),
        "net.2.weight": (64, 64),
        "net.2.bias": (64,),
        "net.4.weight": (1, 64),
        "net.4.bias": (1,),
    }
    return AttentionWeights(
        layers={
            k: rng.normal(size=shape).astype(np.float32) for k, shape in shapes.items()
        },
        mix=mix,
    )


def test_같은_가중치는_같은_바이트로_써지고_다시_읽어도_같다() -> None:
    weights = _random_weights()
    payload = dump_weights(weights)
    assert dump_weights(weights) == payload
    again = load_weights(payload)
    assert again.mix == weights.mix
    for key in LAYER_KEYS:
        assert again.layers[key].tobytes() == weights.layers[key].tobytes()
    assert dump_weights(again) == payload


def test_키가_빠지거나_모양이_다르거나_람다가_범위_밖이면_읽지_않는다() -> None:
    weights = _random_weights()
    broken = dict(weights.layers)
    broken["net.2.bias"] = np.zeros(63, dtype=np.float32)
    with pytest.raises(ModelFormatError):
        dump_weights(AttentionWeights(layers=broken, mix=0.5))
    with pytest.raises(ModelFormatError):
        load_weights(dump_weights(AttentionWeights(layers=weights.layers, mix=1.5)))
    buffer = io.BytesIO()
    with (
        zipfile.ZipFile(io.BytesIO(dump_weights(weights))) as source,
        zipfile.ZipFile(buffer, "w") as target,
    ):
        for info in source.infolist():
            if info.filename != "net.4.bias.npy":
                target.writestr(info, source.read(info))
    with pytest.raises(ModelFormatError):
        load_weights(buffer.getvalue())


def test_이미지에_실린_12월_동결_모형은_메타의_지문_형식_람다와_맞는다() -> None:
    frozen = frozen_model("2026-12")
    assert frozen.meta["format"] == FORMAT
    assert weights_sha256(frozen.weights) == frozen.meta["weights_sha256"]
    # 연구 동결 기록(FREEZE.json)의 모형 파일 지문이다. 다른 모형이 같은 이름으로 실리면 여기서 걸린다.
    assert frozen.meta["source_pt_sha256"].startswith("590c3a4b")
    row = model_row(frozen)
    assert row.trained_by == "research-freeze"
    assert row.validation_b0_ratio == Decimal("1.047613")
    assert row.lambda_value == Decimal("1.0000")
    assert (
        row.train_from_month_kst.isoformat(),
        row.train_to_month_kst.isoformat(),
    ) == (
        "2025-06-01",
        "2026-10-01",
    )
    assert row.validation_month_kst.isoformat() == "2026-11-01"
    assert row.award_month_kst.isoformat() == "2026-12-01"
    assert (row.chosen_step, row.train_unit_count, row.past_round_count) == (
        600,
        52194,
        282436,
    )
    assert (row.memory_window_months, row.memory_minimum_rounds) == (3, 70)


def test_모형_바이트가_메타와_다르면_올리지_않는다() -> None:
    frozen = frozen_model("2026-12")
    tampered = bytearray(frozen.weights)
    tampered[-10] ^= 0x01
    with pytest.raises(ModelImportError):
        model_row(type(frozen)(weights=bytes(tampered), meta=frozen.meta))
    other_lambda = json.loads(json.dumps(frozen.meta, default=str))
    other_lambda["lambda"] = Decimal("0.5")
    with pytest.raises(ModelImportError):
        model_row(type(frozen)(weights=frozen.weights, meta=other_lambda))


def test_이미지에_없는_달의_동결_모형은_찾지_않고_멈춘다() -> None:
    with pytest.raises(ModelImportError):
        frozen_model("2027-01")


def test_동결_모형을_다시_쓰면_어느_플랫폼에서나_동결_파일과_같은_바이트다(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # zip의 만든 시스템 칸 기본값은 Windows 0, 리눅스 3이다. 리눅스 CI에서 같은 가중치의 sha256이 달랐다(#284).
    frozen = frozen_model("2026-12").weights
    original = zipfile.ZipInfo.__init__

    def linux_default(self: zipfile.ZipInfo, *args: object, **kwargs: object) -> None:
        original(self, *args, **kwargs)  # type: ignore[arg-type]
        self.create_system = 3

    for platform_default in (None, linux_default):
        if platform_default is not None:
            monkeypatch.setattr(zipfile.ZipInfo, "__init__", platform_default)
        assert dump_weights(load_weights(frozen)) == frozen
