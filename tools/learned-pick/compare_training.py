"""모듈 책임: 같은 자료·같은 씨앗·같은 스레드로 운영 학습(`learned_pick.trainer`)을 돌려 연구 동결 기록(검증 비율 1.0476, 600걸음)과 견준다(#284).

자료는 연구 채점대 v2의 동결 자료(dataset 피클)를 읽기만 한다. 개찰 달 M 앞의 하한 90% 공고 전부를 `PastMarket`으로 옮기고, 운영
창고(`TrainingStore`)가 연구 창고(`methods/K2/cache/store_*.npz·npy`)와 짝·순서·float16 곡선까지 같은지 먼저 본 뒤 학습한다. 창고가
다르면 학습 결과가 같을 까닭이 없으므로 학습을 건너뛴다. 연구 폴더에는 쓰지 않는다.

사용(learn 그룹 torch, CPU 4스레드, GPU 금지):
  CUDA_VISIBLE_DEVICES="" OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 \
    uv run --project apps/dataplane --group learn python tools/learned-pick/compare_training.py --out <폴더>
    [--month 2026-12] [--skip-store-check] [--steps 1200]

learn 이미지(리눅스) 안에서 최대 메모리를 잴 때는 `--skip-store-check`를 준다. 그래야 연구 자료를 버린 뒤의 최대 상주를 따로 잰다.
"""

from __future__ import annotations

import argparse
import gc
import json
import os
import sys
import time
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from typing import Any

import numpy as np

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "apps" / "dataplane" / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from compare_research import (
    FIRST_RESEARCH_MONTH,
    FORWARD,
    auction_of,
    load_dataset,
)
from eatbid.learned_pick.market import (
    BidColumns,
    PastMarket,
    month_index_of,
)
from eatbid.learned_pick.model import dump_weights, weights_sha256
from eatbid.learned_pick.train_job import (
    TRAIN_FIRST_MONTH,
    _peak_memory_mib,
)
from eatbid.learned_pick.train_store import TrainingStore
from eatbid.learned_pick.trainer import FREEZE_CONFIG, Trainer

K2_CACHE = FORWARD / "2026-12" / "methods" / "K2" / "cache"


def market_from_dataset(ds: Any, month_rel: int, offset: int) -> PastMarket:
    """연구 자료에서 M 앞 하한 90% 공고 전부를 옮긴다 — 운영 학습 읽기(2025-03~M−1)와 같은 범위다."""
    r, b = ds.rounds, ds.bids
    months = np.asarray(r["month_index"], dtype=np.int64)
    rows = np.flatnonzero((months < month_rel) & (r["floor_rate"] == 90))
    rounds = [auction_of(ds, int(i), offset) for i in rows.tolist()]
    starts = np.asarray(r["bid_start"], dtype=np.int64)[rows]
    ends = np.asarray(r["bid_end"], dtype=np.int64)[rows]
    lens = ends - starts
    pos = (
        np.arange(int(lens.sum()))
        - np.repeat(np.cumsum(lens) - lens, lens)
        + np.repeat(starts, lens)
    )
    attempts = np.repeat(np.asarray(r["attempt_id"], dtype=np.int64)[rows], lens)
    party = np.asarray(b["party"], dtype=np.int64)[pos]
    # 운영 읽기는 업체 없는 투찰을 −1로 받는다(PastMarket이 서로 다른 음수로 다시 매긴다).
    party = np.where(party < 0, -1, party)
    values = np.asarray(b["value"], dtype=np.float64)[pos]
    return PastMarket(
        rounds,
        BidColumns(attempt_id=attempts, supplier_party_id=party, floor_relative=values),
    )


def check_store(store: TrainingStore, ds: Any, offset: int) -> dict[str, Any]:
    """연구 창고와 짝(업체·공고·달)·순서·float16 곡선이 같은지 본다. 공고는 attempt 번호로 맞춘다."""
    meta = np.load(K2_CACHE / "store_meta.npz")
    research_curves = np.load(K2_CACHE / "store_curves.npy", mmap_mode="r")
    research_attempt = np.asarray(ds.rounds["attempt_id"], dtype=np.int64)[
        meta["round"]
    ]
    ours_attempt = np.asarray(store.market.rounds["attempt_id"], dtype=np.int64)[
        store.round
    ]
    out: dict[str, Any] = {
        "pairs": [int(store.pair_count), len(meta["firm"])],
        "firm_equal": bool(np.array_equal(store.firm, meta["firm"])),
        "attempt_equal": bool(np.array_equal(ours_attempt, research_attempt)),
        "month_equal": bool(np.array_equal(store.month - offset, meta["month"])),
    }
    if not (out["firm_equal"] and out["attempt_equal"]):
        return out
    differing = 0
    chunk = 200_000
    for start in range(0, store.pair_count, chunk):
        a = store.curves[start : start + chunk]
        b = np.asarray(research_curves[start : start + chunk])
        differing += int((a.view(np.uint16) != b.view(np.uint16)).any(axis=1).sum())
    out["curve_rows_differing"] = differing
    return out


def _reset_peak() -> bool:
    """리눅스에서 최대 상주 기록(VmHWM)을 지금 값으로 되돌린다. 연구 자료 피클은 운영 학습이 읽지 않으므로 그 몫을 뺀다."""
    try:
        Path("/proc/self/clear_refs").write_text("5")
    except OSError:
        return False
    return True


def _status_mib(field: str) -> int | None:
    try:
        text = Path("/proc/self/status").read_text()
    except OSError:
        return None
    for line in text.splitlines():
        if line.startswith(field + ":"):
            return int(line.split()[1]) // 1024
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--month", default="2026-12")
    parser.add_argument("--steps", type=int, default=FREEZE_CONFIG.steps)
    parser.add_argument("--skip-store-check", action="store_true")
    args = parser.parse_args()
    freeze = json.loads(
        (FORWARD / args.month / "FREEZE.json").read_text(encoding="utf-8")
    )
    record = freeze.get("champion", {})
    expected = freeze["training"]["train_log"][0]["best"]
    args.out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    ds = load_dataset(FORWARD / "harness-v2" / "cache" / freeze["data"]["dataset"])
    offset = month_index_of(FIRST_RESEARCH_MONTH)
    month = month_index_of(args.month)
    market = market_from_dataset(ds, month - offset, offset)
    if args.skip_store_check:
        # 연구 창고와 견주지 않으면 자료가 더 필요 없다. 버린 뒤 최대 상주를 다시 재야 운영(DB에서 읽은 시장만 든다)과 같은 몫이 된다.
        del ds
        gc.collect()
    peak_reset = args.skip_store_check and _reset_peak()
    print(
        f"시장 {market.n_rounds}공고 {len(market.bids['party'])}투찰 {time.time() - t0:.0f}s",
        flush=True,
    )
    t1 = time.time()
    store = TrainingStore(market)
    print(f"창고 {store.pair_count}짝 {time.time() - t1:.0f}s", flush=True)
    summary: dict[str, Any] = {
        "month": args.month,
        "research": {
            "ratio": expected["ratio"],
            "step": expected["step"],
            "lambda": expected["lam"],
            "model_sha256": record.get("model_sha256"),
        },
        "env": {
            k: os.environ.get(k)
            for k in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "CUDA_VISIBLE_DEVICES")
        },
    }
    summary["after_store_hwm_mib"] = _status_mib("VmHWM") if peak_reset else None
    if not args.skip_store_check:
        summary["store"] = check_store(store, ds, offset)
        print("창고 대조", summary["store"], flush=True)
        del ds
    config = replace(FREEZE_CONFIG, steps=args.steps)
    trainer = Trainer(
        store,
        award_month=month,
        first_train_month=month_index_of(TRAIN_FIRST_MONTH),
        config=config,
        log=lambda m: print(m, flush=True),
    )
    trained = trainer.train()
    import torch

    payload = dump_weights(trained.weights)
    (args.out / f"k2-{args.month}-operational.npz").write_bytes(payload)
    summary["ours"] = {
        "ratio": str(trained.validation_ratio),
        "step": trained.chosen_step,
        "lambda": trained.weights.mix,
        "model_sha256": weights_sha256(payload),
        "train_units": trained.train_unit_count,
        "validation_units": trained.validation_unit_count,
        "history": [
            {
                "step": c.step,
                "loss": c.loss,
                "ratios": {str(k): v for k, v in c.ratios.items()},
            }
            for c in trained.history
        ],
        "seconds": round(trained.seconds, 1),
        "torch": torch.__version__,
        "threads": torch.get_num_threads(),
        "peak_memory_mib": _peak_memory_mib(),
        # 연구 자료를 버린 뒤부터의 최대 상주(창고 만들기·학습). 운영 학습 파드 limit의 근거다. 리눅스에서 --skip-store-check일 때만 잰다.
        "peak_without_dataset_mib": _status_mib("VmHWM") if peak_reset else None,
    }
    summary["same_step_and_lambda"] = (
        trained.chosen_step == expected["step"]
        and trained.weights.mix == expected["lam"]
    )
    summary["ratio_difference"] = str(
        trained.validation_ratio - Decimal(repr(expected["ratio"]))
    )
    (args.out / f"training-{args.month}.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print(
        json.dumps(
            {k: v for k, v in summary.items() if k != "ours"}, ensure_ascii=False
        ),
        flush=True,
    )
    print(
        json.dumps(
            {k: v for k, v in summary["ours"].items() if k != "history"},
            ensure_ascii=False,
        ),
        flush=True,
    )


if __name__ == "__main__":
    main()
