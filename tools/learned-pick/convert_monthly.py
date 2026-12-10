"""모듈 책임: 연구 실험실이 개찰 달마다 학습한 K2 모형(`attn-K2-<달>.pt`)과 학습 기록을 대조해 확인 대상 재생이 읽는 npz·메타 json으로 옮긴다.

`convert_model.py`는 FREEZE.json의 챔피언 하나(지금 달)를 옮긴다. 확인 대상 재생은 지난 12달마다 그 달 모형이 필요하므로(ADR 0090 결정 6)
연구 2·4단계가 달마다 남긴 모형을 옮긴다. 달마다 FREEZE.json이 없으므로 메타는 세 출처를 서로 대조해 만든다:

- 모형 파일 안의 기록(λ·검증 달·검증 비율·걸음·지난 공고 수·학습 인자),
- 학습 기록 한 줄(`train_K2.log`: 같은 달의 검증 달·고른 걸음·λ·학습 단위 수),
- 모형을 만든 코드 폴더(`methods.py`·`train_attn.py`)의 지문.

하나라도 어긋나면 옮기지 않고 멈춘다. 연구 폴더는 읽기만 한다. GPU를 쓰지 않는다(`CUDA_VISIBLE_DEVICES=""`).

사용(연구 torch 환경, 운영자 절차는 docs/operations/value-check-replay.md):
  CUDA_VISIBLE_DEVICES="" uv run --project apps/dataplane --with torch==2.11.0 \
    --index https://download.pytorch.org/whl/cpu python tools/learned-pick/convert_monthly.py \
    --source <stage2-learn 폴더> <stage2-learn/results/train_K2.log> \
    --source <stage4-confirm/frozen 폴더> <stage4-confirm/sealed/train_K2.log> \
    --out-dir apps/dataplane/src/eatbid/value_check/archive --torch-version 2.11.0+cu128 --device cuda

변환 자체는 CPU에서 텐서를 numpy로 옮기기만 하므로 연구와 다른 torch 판으로 읽어도 바이트가 같다(다시 읽어 대조한다).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "apps" / "dataplane" / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from convert_model import sha256_file, train_unit_months
from eatbid.learned_pick.market import month_index_of, month_name_of
from eatbid.learned_pick.model import (
    FORMAT,
    LAYER_KEYS,
    AttentionWeights,
    dump_weights,
    load_weights,
    weights_sha256,
)

_NAME = re.compile(r"^attn-K2-(\d{4}-\d{2})\.pt$")
# 연구 `train_attn.py`가 고정한 씨앗이다(torch.manual_seed(7), np.random.default_rng(20261204)).
_SEEDS = {"torch": 7, "numpy": 20261204}


def code_hash(folder: Path) -> str:
    """모형을 만든 방법 함수와 학습 코드의 지문 16자다. 파일 순서를 고정해 같은 코드면 같은 지문이다."""
    digest = hashlib.sha256()
    for name in ("methods.py", "train_attn.py"):
        digest.update(name.encode())
        digest.update((folder / name).read_bytes())
    return digest.hexdigest()[:16]


def read_log(path: Path) -> dict[str, dict[str, object]]:
    entries: dict[str, dict[str, object]] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        entry = json.loads(line)
        if entry.get("variant") != "K2":
            continue
        if entry["month"] in entries:
            raise SystemExit(f"학습 기록에 {entry['month']}가 두 번 있다: {path}")
        entries[str(entry["month"])] = entry
    return entries


def convert(
    pt: Path,
    month: str,
    log: dict[str, object],
    code: str,
    torch_version: str,
    device: str,
) -> tuple[bytes, dict[str, object]]:
    import torch

    obj = torch.load(pt, map_location="cpu", weights_only=False)
    if set(obj["state"]) != set(LAYER_KEYS):
        raise SystemExit(f"{pt.name}: state 키가 다르다: {sorted(obj['state'])}")
    validation = obj["val"]
    expected_validation = month_name_of(month_index_of(month) - 1)
    best = log["best"]
    assert isinstance(best, dict)
    checks = {
        "검증 달(모형)": (validation["month"], expected_validation),
        "검증 달(기록)": (log["val"], expected_validation),
        "걸음": (validation["step"], best["step"]),
        "λ": (float(obj["lambda"]), float(best["lam"])),
        "검증 비율": (float(validation["ratio"]), float(best["ratio"])),
        "변형": (obj["args"]["variant"], "K2"),
    }
    for label, (got, want) in checks.items():
        if got != want:
            raise SystemExit(f"{pt.name}: {label}이 다르다 ({got} != {want})")
    layers = {
        key: obj["state"][key].detach().cpu().numpy().astype(np.float32)
        for key in LAYER_KEYS
    }
    weights = AttentionWeights(layers=layers, mix=float(obj["lambda"]))
    payload = dump_weights(weights)
    again = load_weights(payload)
    for key in LAYER_KEYS:
        if again.layers[key].tobytes() != layers[key].tobytes():
            raise SystemExit(f"{pt.name}: {key}가 다시 읽은 값과 다르다")
    if dump_weights(again) != payload:
        raise SystemExit(f"{pt.name}: 같은 가중치가 같은 바이트로 써지지 않는다")
    # 개찰 달은 파일 이름이 말한다. 학습 인자의 cut_month는 4단계에서 창고를 자른 달이라 개찰 달이 아니다.
    train_args = {
        k: v for k, v in obj["args"].items() if k not in {"out_dir", "log_dir"}
    } | {"cut_month": month}
    meta: dict[str, object] = {
        "format": FORMAT,
        "trained_by": "research-freeze",
        "opening_month": month,
        "weights_sha256": weights_sha256(payload),
        "weights_bytes": len(payload),
        "source_pt_sha256": sha256_file(pt),
        "source_pt_path": "/".join(pt.parts[-3:]),
        "code_hash": code,
        "n_past_rounds": int(obj["n_past_rounds"]),
        "lambda": float(obj["lambda"]),
        "hidden": int(obj["hidden"]),
        "n_in": int(obj["n_in"]),
        "validation_month": validation["month"],
        "validation_ratio_vs_b0": float(validation["ratio"]),
        "validation_step": int(validation["step"]),
        "train_units": int(str(log["n_train_units"])),
        "train_unit_months": train_unit_months(train_args),
        "train_args": train_args,
        "seeds": _SEEDS,
        "torch": torch_version,
        "device": device,
    }
    return payload, meta


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--source",
        nargs=2,
        action="append",
        metavar=("FOLDER", "TRAIN_LOG"),
        required=True,
        help="cache/attn-K2-<달>.pt를 가진 코드 폴더와 그 학습 기록",
    )
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument(
        "--torch-version",
        required=True,
        help="모형을 학습한 torch 판(연구 기록에서 옮긴다)",
    )
    parser.add_argument(
        "--device", required=True, help="모형을 학습한 장치(연구 기록에서 옮긴다)"
    )
    args = parser.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    summary = []
    for folder_text, log_text in args.source:
        folder = Path(folder_text)
        log = read_log(Path(log_text))
        code = code_hash(folder)
        for pt in sorted((folder / "cache").glob("attn-K2-*.pt")):
            matched = _NAME.match(pt.name)
            if matched is None:
                continue
            month = matched.group(1)
            if month in seen:
                raise SystemExit(f"{month} 모형이 두 출처에 있다")
            if month not in log:
                raise SystemExit(f"{month} 모형의 학습 기록이 없다: {log_text}")
            seen.add(month)
            payload, meta = convert(
                pt, month, log[month], code, args.torch_version, args.device
            )
            (args.out_dir / f"k2-{month}.npz").write_bytes(payload)
            (args.out_dir / f"k2-{month}.json").write_text(
                json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
            )
            summary.append({"month": month, "weights_sha256": meta["weights_sha256"]})
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
