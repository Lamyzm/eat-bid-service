"""모듈 책임: 연구 실험실이 동결한 K2 모형(torch .pt)을 dataplane이 읽는 npz(가중치)와 메타 json으로 옮기고 지문을 남긴다.

연구 PC의 torch(CPU)로 돌린다. 연구 폴더는 읽기만 한다. npz 형식은 `eatbid.learned_pick.model`이 소유하고, 이 도구는 그 형식의
`dump_weights`로 쓴 뒤 `load_weights`로 다시 읽어 가중치가 바이트까지 같은지 확인한다. 메타에는 원본 .pt의 sha256과 FREEZE.json의
학습 기록(검증 달·비율·걸음·λ·지난 공고 수·코드 지문·torch 판)을 옮겨 `mart.learned_pick_model` 열을 채울 재료로 둔다.

사용(연구 torch 환경):
  CUDA_VISIBLE_DEVICES="" uv run --project apps/dataplane --with torch==2.11.0 \
    --index https://download.pytorch.org/whl/cpu python tools/learned-pick/convert_model.py \
    --freeze <lab/forward/2026-12/FREEZE.json> --out-dir <출력 폴더>
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "apps" / "dataplane" / "src"))

from eatbid.learned_pick.market import month_index_of, month_name_of  # noqa: E402
from eatbid.learned_pick.model import (  # noqa: E402
    FORMAT,
    LAYER_KEYS,
    AttentionWeights,
    dump_weights,
    load_weights,
    weights_sha256,
)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


# 연구 채점대의 달 번호 0이다(`harness.data.MONTHS`의 첫 달). 학습 인자 `first_train_month`가 이 달에서 센 번호다.
RESEARCH_FIRST_MONTH = "2025-03"


def train_unit_months(args: dict[str, object]) -> list[str]:
    """학습 단위 달 범위. 첫 달은 연구 첫 달에서 `first_train_month`만큼 뒤, 끝 달은 개찰 달 M의 두 달 앞이다(M−1은 검증 달)."""
    first = month_index_of(RESEARCH_FIRST_MONTH) + int(str(args["first_train_month"]))
    if int(str(args["last_train_months"])) != 0:
        raise SystemExit(
            "last_train_months가 0이 아니다 — 학습 끝 달 규칙을 다시 확인한다"
        )
    last = month_index_of(str(args["cut_month"])) - 2
    return [month_name_of(first), month_name_of(last)]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--freeze", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    args = parser.parse_args()
    import torch

    freeze = json.loads(args.freeze.read_text(encoding="utf-8"))
    forward_root = args.freeze.resolve().parents[1]
    champion = freeze["champion"]
    if champion["method"] != "K2":
        raise SystemExit(f"챔피언이 K2가 아니다: {champion['method']}")
    source = forward_root / champion["model_path"]
    source_sha = sha256_file(source)
    if source_sha != champion["model_sha256"]:
        raise SystemExit("모형 파일 지문이 FREEZE.json과 다르다 — 옮기지 않는다")
    obj = torch.load(source, map_location="cpu", weights_only=False)
    layers = {
        key: obj["state"][key].detach().cpu().numpy().astype(np.float32)
        for key in LAYER_KEYS
    }
    if set(obj["state"]) != set(LAYER_KEYS):
        raise SystemExit(f"state 키가 다르다: {sorted(obj['state'])}")
    weights = AttentionWeights(layers=layers, mix=float(obj["lambda"]))
    payload = dump_weights(weights)
    again = load_weights(payload)
    for key in LAYER_KEYS:
        if again.layers[key].tobytes() != layers[key].tobytes():
            raise SystemExit(f"{key}가 다시 읽은 값과 다르다")
    if dump_weights(again) != payload:
        raise SystemExit("같은 가중치가 같은 바이트로 써지지 않는다")
    training = freeze["training"]
    best = training["train_log"][0]["best"]
    inside = training["model_inside"]
    meta = {
        "format": FORMAT,
        "trained_by": "research-freeze",
        "opening_month": freeze["month"],
        "weights_sha256": weights_sha256(payload),
        "weights_bytes": len(payload),
        "source_pt_sha256": source_sha,
        "source_pt_path": champion["model_path"],
        "code_hash": champion["code_hash"],
        "harness_hash": freeze["harness"]["harness_hash"],
        "data_fingerprint": freeze["data"]["data_fingerprint"],
        "n_past_rounds": inside["n_past_rounds"],
        "lambda": inside["lambda"],
        "hidden": inside["hidden"],
        "n_in": inside["n_in"],
        "validation_month": inside["val"]["month"],
        "validation_ratio_vs_b0": inside["val"]["ratio"],
        "validation_step": inside["val"]["step"],
        "train_units": training["train_log"][0]["n_train_units"],
        "train_unit_months": train_unit_months(inside["args"]),
        "train_args": inside["args"] | {"out_dir": None, "log_dir": None},
        "seeds": {"torch": 7, "numpy": 20261204},
        "torch": training["torch"],
        "device": training["device"],
        "best_lambda_from_log": best["lam"],
        "frozen_at": freeze["frozen_at"],
    }
    if meta["lambda"] != best["lam"] or meta["validation_step"] != best["step"]:
        raise SystemExit("모형 안의 λ·걸음이 학습 기록과 다르다")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    month = freeze["month"]
    (args.out_dir / f"k2-{month}.npz").write_bytes(payload)
    (args.out_dir / f"k2-{month}.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(
        json.dumps(
            {
                "weights_sha256": meta["weights_sha256"],
                "bytes": len(payload),
                "source_pt_sha256": source_sha,
            }
        )
    )


if __name__ == "__main__":
    main()
