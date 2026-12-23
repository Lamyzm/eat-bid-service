"""모듈 책임: 같은 자료 시점에서 dataplane 학습 맞춤 엔진과 연구 `compute_values.py`(K2)가 공고마다 같은 배수를 내는지 대조한다.

자료는 연구 채점대 v2의 동결 자료(dataset 피클)를 읽기만 한다. 연구 쪽은 `lab/forward/compute_values.py`를 고치지 않고 연구
torch 환경에서 업체마다 한 프로세스로 부른다(동결 지문 검사를 그대로 거친다). 운영 쪽은 같은 자료를 `PastMarket`으로 옮겨
`LearnedPickEngine`과 npz 모형으로 계산한다. 대상 공고는 같은 개찰 달 기억 창(2026-12 → 2026-09~11)에 넣은 지난 달 공고다
— 마감 전 김해 공고가 0건이라 연구 진행 기록과 같은 꼴의 대상(관측 열만)을 지난 달에서 만든다.

결과는 업체마다 공고 수·일치 수와, 어긋난 공고의 1·2등 칸 차이(여유)를 json으로 남긴다. 연구 폴더에는 쓰지 않는다.

사용(이 저장소의 dataplane 환경, torch 없음):
  uv run --project apps/dataplane python tools/learned-pick/compare_research.py --model <k2-2026-12.npz> --out <폴더>
    (--firms <업체 번호,…> | --top-firms 4) [--target-month 2026-11] [--limit 0]
    [--reuse-research <앞서 받은 research-K2-<업체>.json 폴더>]
"""

from __future__ import annotations

import argparse
import json
import os
import pickle
import subprocess
import sys
import time
from decimal import Decimal
from pathlib import Path
from typing import Any

import numpy as np

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "apps" / "dataplane" / "src"))

from eatbid.learned_pick.engine import LearnedPickEngine  # noqa: E402
from eatbid.learned_pick.grid import WINDOW_MONTHS  # noqa: E402
from eatbid.learned_pick.market import (  # noqa: E402
    AuctionInput,
    BidInput,
    PastMarket,
    month_index_of,
)
from eatbid.learned_pick.model import load_weights  # noqa: E402
from eatbid.learned_pick.observable import CODE_COLUMNS  # noqa: E402

# 운영 이미지(Alpine) 안에서 같은 대조를 돌릴 때는 연구 폴더를 읽기 전용으로 붙이고 이 변수로 가리킨다.
RESEARCH = Path(
    os.environ.get(
        "EATBID_RESEARCH_ROOT",
        "F:/Project/eat-bid/data/mechanism/firm-backtest/research-2026-12",
    )
)
FORWARD = RESEARCH / "lab" / "forward"
FIRST_RESEARCH_MONTH = "2025-03"  # 연구 채점대 달 번호 0
RESEARCH_ENV = [
    "uv",
    "run",
    "--project",
    "F:/Project/eat-bid-service/.worktrees/249-firm-backtest/apps/dataplane",
    "--with",
    "numpy",
    "--with",
    "scipy",
    "--with",
    "torch==2.11.0",
    "--index",
    "https://download.pytorch.org/whl/cpu",
    "python",
]


class _DatasetStub:
    """연구 `harness.data.Dataset`을 채점대 import 없이 풀어 읽기 위한 자리(속성만 받는다)."""


class _Unpickler(pickle.Unpickler):
    def find_class(self, module: str, name: str) -> Any:
        if module == "harness.data" and name == "Dataset":
            return _DatasetStub
        return super().find_class(module, name)


def load_dataset(path: Path) -> Any:
    with path.open("rb") as handle:
        return _Unpickler(handle).load()


def _text(value: Any) -> str | None:
    return None if value is None or value == "" else str(value)


def _decimal(value: float) -> Decimal | None:
    return None if not np.isfinite(value) else Decimal(repr(float(value)))


def auction_of(ds: Any, i: int, offset: int) -> AuctionInput:
    r = ds.rounds
    return AuctionInput(
        attempt_id=int(r["attempt_id"][i]),
        revision_id=0,
        month_index=int(r["month_index"][i]) + offset,
        floor_rate_percent=int(r["floor_rate"][i]),
        base_amount=_decimal(float(r["base_amount"][i])),
        purchaser_organization_id=int(r["purchaser_organization_id"][i]),
        announced_kst=_text(r["announced_kst"][i]),
        deadline_kst=_text(r["deadline_kst"][i]),
        opened_kst=_text(r["opened_kst"][i]),
        codes={c: _text(r[c][i]) for c in CODE_COLUMNS},
        has_category_label=bool(r["has_category_label"][i]),
    )


def market_from_dataset(ds: Any, month_rel: int, offset: int) -> PastMarket:
    """연구 자료에서 운영 엔진이 읽는 창(M−6~M−1, 하한 90%)만 옮긴다 — 운영 core 읽기와 같은 범위다."""
    r, b = ds.rounds, ds.bids
    months = np.asarray(r["month_index"], dtype=np.int64)
    rows = np.flatnonzero(
        (months >= month_rel - 2 * WINDOW_MONTHS)
        & (months < month_rel)
        & (r["floor_rate"] == 90)
    )
    rounds = [auction_of(ds, int(i), offset) for i in rows.tolist()]
    bids: list[BidInput] = []
    for i in rows.tolist():
        s, e = int(r["bid_start"][i]), int(r["bid_end"][i])
        attempt = int(r["attempt_id"][i])
        for party, value in zip(
            b["party"][s:e].tolist(), b["value"][s:e].tolist(), strict=True
        ):
            bids.append(
                BidInput(
                    attempt,
                    None if party < 0 else int(party),
                    Decimal(repr(float(value))),
                )
            )
    return PastMarket(rounds, bids)


def target_rows(
    ds: Any, target_rel: int, limit: int
) -> tuple[list[dict[str, str]], list[AuctionInput]]:
    """연구 `compute_values.build_targets`가 읽는 행 꼴과 같은 공고의 AuctionInput."""
    r = ds.rounds
    rows = np.flatnonzero(
        (np.asarray(r["month_index"]) == target_rel)
        & (r["floor_rate"] == 90)
        & r["has_feature"]
    )
    if limit:
        rows = rows[:limit]
    payload, auctions = [], []
    for i in rows.tolist():
        org = int(r["purchaser_organization_id"][i])
        row = {
            "auction_attempt_id": str(int(r["attempt_id"][i])),
            "floor_rate": "90.000",
            "base_amount": repr(float(r["base_amount"][i])),
            "purchaser_organization_id": "" if org < 0 else str(org),
            "has_category_label": "t" if bool(r["has_category_label"][i]) else "f",
        }
        for c in ("announced_kst", "deadline_kst", "opened_kst", *CODE_COLUMNS):
            row[c] = _text(r[c][i]) or ""
        payload.append(row)
        auctions.append(auction_of(ds, int(i), 0))
    return payload, auctions


def research_values(
    firm: int, month: str, targets: Path, out: Path
) -> dict[str, Any] | None:
    env = {
        **os.environ,
        "CUDA_VISIBLE_DEVICES": "",
        "OMP_NUM_THREADS": "4",
        "MKL_NUM_THREADS": "4",
        "PYTHONIOENCODING": "utf-8",
        "EATBID_RESEARCH_FORWARD": month,
    }
    env.pop("EATBID_RESEARCH_UNSEAL", None)
    command = [
        *RESEARCH_ENV,
        str(FORWARD / "compute_values.py"),
        "--method",
        "K2",
        "--month",
        month,
        "--firm",
        str(firm),
        "--targets",
        str(targets),
        "--out",
        str(out),
    ]
    done = subprocess.run(
        command, env=env, capture_output=True, text=True, encoding="utf-8", check=False
    )
    if done.returncode != 0:
        if "70 미만" in (done.stderr + done.stdout):
            return None
        raise SystemExit(
            f"연구 compute_values 실패(업체 {firm}): {done.stderr[-1500:]}"
        )
    return json.loads(out.read_text(encoding="utf-8"))


def top_firms(ds: Any, month_rel: int, count: int, exclude: set[int]) -> list[int]:
    """창(M−3~M−1) 하한 90% 공고를 가장 많이 넣은 업체. 기억이 큰 업체에서 주의 계산이 가장 길다."""
    r, b = ds.rounds, ds.bids
    months = np.asarray(r["month_index"], dtype=np.int64)
    window = np.flatnonzero(
        (months >= month_rel - WINDOW_MONTHS)
        & (months < month_rel)
        & (r["floor_rate"] == 90)
    )
    in_window = np.isin(b["round"], window) & (b["party"] >= 0)
    pairs = np.unique(
        b["round"][in_window].astype(np.int64) * (1 << 32) + b["party"][in_window]
    )
    firms, counts = np.unique(pairs & ((1 << 32) - 1), return_counts=True)
    order = np.argsort(-counts, kind="stable")
    return [int(f) for f in firms[order] if int(f) not in exclude][:count]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--month", default="2026-12")
    parser.add_argument("--target-month", default="2026-11")
    # 대상 업체 번호는 저장소에 두지 않는다. 실행할 때 --firms 로 넘긴다.
    parser.add_argument("--firms", default="")
    parser.add_argument("--top-firms", type=int, default=0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--skip-research", action="store_true")
    # 연구 torch 환경이 없는 곳(운영 이미지)에서는 앞서 받은 연구 결과 json을 다시 쓴다. 대상 공고 목록이 같아야 하므로
    # 아래에서 공고 번호 순서를 그대로 대조한다.
    parser.add_argument("--reuse-research", type=Path)
    args = parser.parse_args()
    if not args.firms and not args.top_firms:
        parser.error("--firms 또는 --top-firms 로 대상 업체를 넘겨 주세요.")
    freeze = json.loads(
        (FORWARD / args.month / "FREEZE.json").read_text(encoding="utf-8")
    )
    dataset_path = FORWARD / "harness-v2" / "cache" / freeze["data"]["dataset"]
    t0 = time.time()
    ds = load_dataset(dataset_path)
    offset = month_index_of(FIRST_RESEARCH_MONTH)
    month_rel = month_index_of(args.month) - offset
    target_rel = month_index_of(args.target_month) - offset
    args.out.mkdir(parents=True, exist_ok=True)
    payload, targets = target_rows(ds, target_rel, args.limit)
    targets_path = args.out / f"targets-{args.target_month}.json"
    targets_path.write_text(
        json.dumps({"rows": payload}, ensure_ascii=False), encoding="utf-8"
    )
    firms = [int(x) for x in args.firms.split(",") if x]
    firms += top_firms(ds, month_rel, args.top_firms, set(firms))
    market = market_from_dataset(ds, month_rel, offset)
    weights = load_weights(args.model.read_bytes())
    engine = LearnedPickEngine(market, month_index_of(args.month), weights)
    print(
        f"자료 {dataset_path.name} 적재 {time.time() - t0:.0f}초, 창 공고 {market.n_rounds}, 대상 {len(targets)}, 업체 {firms}",
        flush=True,
    )
    summary: dict[str, Any] = {
        "month": args.month,
        "target_month": args.target_month,
        "targets": len(targets),
        "dataset": dataset_path.name,
        "model": args.model.name,
        "firms": {},
    }
    for firm in firms:
        t1 = time.time()
        ours = engine.pick(firm, targets)
        ours_seconds = time.time() - t1
        reused = (
            args.reuse_research / f"research-K2-{firm}.json"
            if args.reuse_research
            else None
        )
        research = (
            None
            if args.skip_research
            else json.loads(reused.read_text(encoding="utf-8"))
            if reused is not None
            else research_values(
                firm, args.month, targets_path, args.out / f"research-K2-{firm}.json"
            )
        )
        entry: dict[str, Any] = {"ours_seconds": round(ours_seconds, 1)}
        if ours is None or (research is None and not args.skip_research):
            entry["note"] = (
                f"값 없음(기억 70 미만) — 운영 {ours is None}, 연구 {research is None}"
            )
            summary["firms"][str(firm)] = entry
            print(firm, entry, flush=True)
            continue
        margins = np.array([p.margin for p in ours])
        entry.update(
            memory_rounds=ours[0].memory_rounds if ours else 0,
            min_margin=float(margins.min()) if len(margins) else None,
            below_1e6=int((margins < 1e-6).sum()),
        )
        if research is not None:
            assert research["attempt_id"] == [p.attempt_id for p in ours]
            theirs = research["multiples"]
            mismatch = [
                {
                    "attempt_id": p.attempt_id,
                    "ours": p.multiple,
                    "research": t,
                    "margin": p.margin,
                    "seat_value_ours": p.seat_value,
                    "seat_value_research": research["expected"][i],
                }
                for i, (p, t) in enumerate(zip(ours, theirs, strict=True))
                if p.multiple != t
            ]
            seat_diff = np.abs(
                np.array([p.seat_value for p in ours]) - np.array(research["expected"])
            )
            entry.update(
                n=len(ours),
                equal=len(ours) - len(mismatch),
                mismatches=mismatch[:50],
                max_seat_value_diff=float(seat_diff.max()) if len(seat_diff) else 0.0,
                research_seconds=research["seconds"],
                research_code_hash=research["code_hash"],
                research_model_sha256=research["model_sha256"],
                research_n_past_rounds=research["n_past_rounds"],
            )
        summary["firms"][str(firm)] = entry
        print(firm, {k: v for k, v in entry.items() if k != "mismatches"}, flush=True)
        (args.out / "summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8"
        )
    total = sum(e.get("n", 0) for e in summary["firms"].values())
    equal = sum(e.get("equal", 0) for e in summary["firms"].values())
    summary["total"] = {"n": total, "equal": equal}
    (args.out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print(json.dumps(summary["total"]), flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    main()
