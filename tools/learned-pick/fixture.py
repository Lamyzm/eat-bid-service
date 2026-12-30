"""모듈 책임: 합성 시장에 연구 동결 K2 함수를 그대로 돌려 dataplane 대조 테스트의 정답(입력 json·기대 배열 npz)을 만든다(ADR 0076 결정 10).

연구 폴더는 읽기만 한다. 연구 코드(채점대 v2 `harness`, 동결 사본 `lab/forward/2026-12/methods/K2`)를 import해 업체 기억·대상 특징·겹침
특징·짝 특징·모형 예측 곡선·고른 배수를 그대로 얻는다. 모형 파일의 "본 지난 공고 수" 확인은 합성 시장이라 맞을 수 없으므로 거치지
않고, 같은 state를 같은 `AttnKernel`에 실어 부른다. 합성 시장은 씨앗 고정 난수로 만들고 실제 업체 번호·사업자번호·기관 번호를 쓰지
않는다(ADR 0067 결정 7).

값 목록(#1531)의 정답은 `research-tickets-expected.npz`에 따로 쓴다. 연구 13단계 `core.py`의 `below_matrix`·`greedy`를 그대로 부르고, 회차의
무게는 같은 파일 `Weights.of`의 식(λ × 주의 무게 + (1 − λ) ÷ 회차 수)이다. 13단계는 열 개까지 골랐으므로 개수만 스무 개로 넘긴다.

사용(연구 torch 환경, GPU 끔):
  CUDA_VISIBLE_DEVICES="" EATBID_RESEARCH_FORWARD=2026-12 PYTHONDONTWRITEBYTECODE=1 NUMBA_CACHE_DIR=<임시 폴더> \
    uv run --project apps/dataplane --with scipy --with numba --with torch==2.11.0 --index https://download.pytorch.org/whl/cpu \
    python tools/learned-pick/fixture.py --out-dir <출력 폴더>
`NUMBA_CACHE_DIR`를 정하지 않으면 13단계 함수의 번역 결과가 연구 폴더에 쓰인다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import types
from pathlib import Path

import numpy as np

FORWARD = Path("F:/Project/eat-bid/data/mechanism/firm-backtest/research-2026-12/lab/forward")
HARNESS = FORWARD / "harness-v2"
K2_DIR = FORWARD / "2026-12" / "methods" / "K2"
STAGE13 = FORWARD.parents[1] / "stage13-k2-split"
MONTH = "2026-12"
PAST_MONTHS = ("2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11")
SEED = 20261206
# 기억 70건을 넘는 업체 둘, 넘지 못하는 업체 하나. 번호는 합성이다.
FIRMS = (7, 8, 9)
TICKET_COUNT = 20
# 2026-12 모형의 λ는 1이라 단순 평균과 섞는 식이 드러나지 않는다. 같은 모형에 λ만 바꾼 정답을 하나 더 둔다.
MIXED_LAMBDA = 0.5
CODE_COLUMNS = (
    "eligibility_area",
    "location_sido",
    "location_sigungu",
    "award_method",
    "planned_price_method",
    "solo_bid_method",
    "item",
    "main_item_restriction",
    "certification_kind",
    "announcement_change_kind",
)


def _maybe(rng: np.random.Generator, value: str, missing: float) -> str | None:
    return None if rng.random() < missing else value


def _auction(rng: np.random.Generator, attempt_id: int, month: str) -> dict[str, object]:
    year, mon = (int(x) for x in month.split("-"))
    day = int(rng.integers(1, 28))
    hour = int(rng.choice([9, 10, 11, 14, 16]))
    lead = int(rng.integers(1, 12))
    deadline = f"{month}-{day:02d}T{hour:02d}:00"
    announced_day = max(1, day - lead)
    announced = f"{month}-{announced_day:02d}T{int(rng.choice([9, 13, 17])):02d}:{int(rng.choice([0, 30])):02d}"
    opened = f"{month}-{day:02d}T{hour + 1:02d}:00"
    areas = sorted(rng.choice(["91001", "91002", "91003", "91004", "91005", "91006"], size=int(rng.integers(1, 4)), replace=False))
    sido = str(rng.choice(["92", "93", "94"]))
    items = sorted(rng.choice(["A10", "A20", "B30", "C40", "D50"], size=int(rng.integers(1, 3)), replace=False))
    base = round(float(np.exp(rng.normal(16.5, 0.9))), 2)
    return {
        "attempt_id": attempt_id,
        "revision_id": attempt_id * 10 + 1,
        "month": month,
        "floor_rate_percent": 90,
        "base_amount": f"{base:.2f}",
        "purchaser_organization_id": int(rng.integers(501, 531)) if rng.random() > 0.03 else -1,
        "announced_kst": announced if rng.random() > 0.05 else None,
        "deadline_kst": deadline,
        "opened_kst": opened,
        "codes": {
            "eligibility_area": ";".join(areas) if rng.random() > 0.04 else None,
            "location_sido": sido,
            "location_sigungu": _maybe(rng, f"{sido}{int(rng.integers(1, 6)):03d}", 0.05),
            "award_method": str(rng.choice(["003", "011", "012"])),
            "planned_price_method": _maybe(rng, str(rng.choice(["1", "2"])), 0.1),
            "solo_bid_method": _maybe(rng, str(rng.choice(["Y", "N"])), 0.2),
            "item": ";".join(items),
            "main_item_restriction": _maybe(rng, "R1", 0.7),
            "certification_kind": _maybe(rng, str(rng.choice(["H", "G"])), 0.6),
            "announcement_change_kind": _maybe(rng, "C1", 0.85),
        },
        "has_category_label": bool(rng.random() > 0.3),
    }


def synthetic_market() -> dict[str, object]:
    """지난 여섯 달 하한 90% 공고·투찰과 개찰 달 대상 공고. 같은 씨앗이면 같은 시장이다."""
    rng = np.random.default_rng(SEED)
    rounds: list[dict[str, object]] = []
    bids: list[dict[str, object]] = []
    attempt = 100000
    for month_number, month in enumerate(PAST_MONTHS):
        recent = month_number >= len(PAST_MONTHS) - 3
        for _ in range(70):
            attempt += int(rng.integers(1, 4))
            auction = _auction(rng, attempt, month)
            rounds.append(auction)
            if rng.random() < 0.03:
                continue  # 투찰 0건 공고도 지난 공고 특징으로 남는다
            participants = set(int(x) for x in rng.choice(np.arange(10, 60), size=int(rng.integers(4, 22)), replace=False))
            if recent and rng.random() < 0.95:
                participants.add(7)
            if recent and rng.random() < 0.85:
                participants.add(8)
            if rng.random() < 0.3:
                participants.add(9)
            for party in sorted(participants):
                value = float(np.clip(rng.normal(0.995, 0.009), 0.972, 1.028))
                if rng.random() < 0.25:
                    value = round(value, 4)  # 같은 값 투찰(동점)이 생기게 한다
                bids.append([attempt, party, f"{value:.8f}"])
                if rng.random() < 0.02:
                    # 한 업체가 한 공고에 두 번 넣은 줄
                    bids.append([attempt, party, f"{value + 0.0007:.8f}"])
            if rng.random() < 0.05:
                bids.append([attempt, None, f"{rng.uniform(0.98, 1.01):.8f}"])
    targets = []
    for _ in range(40):
        attempt += int(rng.integers(1, 4))
        targets.append(_auction(rng, attempt, MONTH))
    return {"seed": SEED, "month": MONTH, "rounds": rounds, "bids": bids, "targets": targets}


def _digest(array: np.ndarray) -> str:
    return hashlib.sha256(np.ascontiguousarray(array).tobytes()).hexdigest()


def research_dataset(market: dict[str, object], data_module: types.ModuleType):
    """합성 시장을 연구 `data.build`와 같은 꼴의 Dataset으로 만든다(공고 (달, 번호) 순, 투찰 (공고, 배수, 업체) 순)."""
    D = data_module
    rounds_in = sorted(market["rounds"], key=lambda r: (D.MONTH_INDEX[r["month"]], r["attempt_id"]))  # type: ignore[index]
    position = {r["attempt_id"]: i for i, r in enumerate(rounds_in)}
    bids_in = market["bids"]  # type: ignore[index]
    att = np.array([b[0] for b in bids_in], dtype=np.int64)
    party = np.array([-1 if b[1] is None else b[1] for b in bids_in], dtype=np.int64)
    blank = party == -1
    party[blank] = -np.arange(1, blank.sum() + 1)
    value = np.array([float(b[2]) for b in bids_in], dtype=np.float64)
    value_i = np.rint(value * 1e8).astype(np.int64)
    round_of = np.array([position[a] for a in att.tolist()], dtype=np.int64)
    order = np.lexsort((party, value_i, round_of))
    att, party, value, value_i, round_of = att[order], party[order], value[order], value_i[order], round_of[order]
    n = len(rounds_in)
    counts = np.bincount(round_of, minlength=n)
    ends = np.cumsum(counts)
    starts = ends - counts
    feat = {c: np.empty(n, dtype=object) for c in ("announced_kst", "deadline_kst", "opened_kst", *CODE_COLUMNS)}
    for i, r in enumerate(rounds_in):
        for c in ("announced_kst", "deadline_kst", "opened_kst"):
            feat[c][i] = r[c] or None
        for c in CODE_COLUMNS:
            feat[c][i] = r["codes"][c] or None
    month_index = np.array([D.MONTH_INDEX[r["month"]] for r in rounds_in], dtype=np.int16)
    rounds = {
        "attempt_id": np.array([r["attempt_id"] for r in rounds_in], dtype=np.int64),
        "month_index": month_index,
        "planned_ratio": np.full(n, 1.0),
        "floor_rate": np.full(n, 90, dtype=np.int16),
        "bid_start": starts.astype(np.int64),
        "bid_end": ends.astype(np.int64),
        "n_bids": counts.astype(np.int64),
        "planned_ratio_i": np.full(n, 100000000, dtype=np.int64),
        **feat,
        "base_amount": np.array([float(r["base_amount"]) for r in rounds_in]),
        "planned_amount": np.array([float(r["base_amount"]) for r in rounds_in]),
        "purchaser_organization_id": np.array([r["purchaser_organization_id"] for r in rounds_in], dtype=np.int64),
        "multi_purchaser": np.zeros(n, dtype=bool),
        "roster_submission_count": np.full(n, -1, dtype=np.int64),
        "source_roster_size": np.full(n, -1, dtype=np.int64),
        "has_category_label": np.array([r["has_category_label"] for r in rounds_in], dtype=bool),
        "has_feature": np.ones(n, dtype=bool),
        "gimhae": np.zeros(n, dtype=bool),
    }
    bids = {
        "party": party,
        "value": value,
        "value_i": value_i,
        "round": round_of,
        "month_index": month_index[round_of],
        "Fv": D.F(value),
    }
    return D.Dataset(rounds, bids, {"synthetic_seed": market["seed"]})


def research_targets(market: dict[str, object], observable: tuple[str, ...]) -> types.MappingProxyType:
    rows = market["targets"]  # type: ignore[index]
    cols: dict[str, np.ndarray] = {
        "attempt_id": np.array([r["attempt_id"] for r in rows], dtype=np.int64),
        "floor_rate": np.array([r["floor_rate_percent"] for r in rows], dtype=np.int16),
        "base_amount": np.array([float(r["base_amount"]) for r in rows]),
        "purchaser_organization_id": np.array([r["purchaser_organization_id"] for r in rows], dtype=np.int64),
        "has_category_label": np.array([r["has_category_label"] for r in rows], dtype=bool),
    }
    for c in ("announced_kst", "deadline_kst", "opened_kst"):
        cols[c] = np.array([r[c] or None for r in rows], dtype=object)
    for c in CODE_COLUMNS:
        cols[c] = np.array([r["codes"][c] or None for r in rows], dtype=object)
    return types.MappingProxyType({k: cols[k] for k in observable})


def research_tickets(ds, firm: int, rounds: np.ndarray, weights: np.ndarray, first: np.ndarray) -> np.ndarray:
    """13단계 `seqs.py`가 α = 1로 고르는 흐름이다: 회차마다 아래 경쟁 → 대상마다 첫 칸을 두고 무게를 준 탐욕 선택."""
    import core as c

    below = c.below_matrix(
        rounds, ds.rounds["bid_start"], ds.rounds["bid_end"], ds.bids["party"], ds.bids["value_i"], ds.bids["Fv"], np.array([firm]), c.X_I8
    )
    again = np.argmax(c.X_CDF[None, : c.NG] - weights @ below[:, : c.NG], axis=1)
    assert np.array_equal(again, first), "13단계 무게로 다시 고른 첫 칸이 K2와 다르다"
    return np.stack([c.greedy(below, w, int(x), TICKET_COUNT, c.X_CDF) for w, x in zip(weights, first, strict=True)]) + 9800


def _market_json(document: dict[str, object]) -> str:
    """사람이 diff로 읽을 수 있게 공고·투찰 한 줄에 하나씩 쓴다."""
    lines = ["{"]
    keys = list(document)
    for i, key in enumerate(keys):
        value = document[key]
        tail = "," if i < len(keys) - 1 else ""
        if isinstance(value, list):
            lines.append(f" {json.dumps(key)}: [")
            for j, item in enumerate(value):
                comma = "," if j < len(value) - 1 else ""
                lines.append("  " + json.dumps(item, ensure_ascii=False, separators=(",", ":")) + comma)
            lines.append(" ]" + tail)
        else:
            lines.append(f" {json.dumps(key)}: " + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + tail)
    lines.append("}")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", type=Path, required=True)
    args = parser.parse_args()
    if os.environ.get("CUDA_VISIBLE_DEVICES") != "":
        raise SystemExit('CUDA_VISIBLE_DEVICES=""로만 부른다(GPU를 쓰지 않는다)')
    if not os.environ.get("NUMBA_CACHE_DIR"):
        raise SystemExit("NUMBA_CACHE_DIR를 연구 폴더 밖으로 정한다(연구 폴더에 쓰지 않는다)")
    os.environ.setdefault("EATBID_RESEARCH_FORWARD", MONTH)
    sys.path.insert(0, str(HARNESS))
    import harness  # noqa: F401  v2를 먼저 sys.modules에 둔다
    from harness import Context, PastView
    from harness import data as D
    from harness.data import OBSERVABLE

    # 13단계 폴더를 K2 폴더보다 뒤에 둔다. v2 채점대는 이미 sys.modules에 있어 13단계가 부르는 `harness`도 v2다.
    sys.path.append(str(STAGE13))
    sys.path.insert(0, str(K2_DIR))
    import torch
    from shelf import scorectx as sc
    from shelf.attn import FEAT_KEYS, MEM_KEYS, AttnKernel, pair_tensor, to_tensors

    torch.set_num_threads(4)
    market = synthetic_market()
    ds = research_dataset(market, D)
    pv = PastView(ds, MONTH, f"forward:{MONTH}")
    targets = research_targets(market, OBSERVABLE)
    obj = torch.load(K2_DIR / "cache" / f"attn-K2-{MONTH}.pt", map_location="cpu", weights_only=False)
    model = AttnKernel(n_in=obj["n_in"], hidden=obj["hidden"])
    model.load_state_dict(obj["state"])
    model.eval()
    lam = float(obj["lambda"])
    arrays: dict[str, np.ndarray] = {}
    tickets: dict[str, np.ndarray] = {}
    digests: dict[str, str] = {}
    summary: dict[str, object] = {"firms": {}}
    month_offset = D.MONTH_INDEX["2025-03"]
    for firm in FIRMS:
        ctx = Context(firm, MONTH, 90, pv, targets)
        mem = sc.firm_memory(ctx)
        if mem is None:
            summary["firms"][str(firm)] = {"memory": None}  # type: ignore[index]
            continue
        with torch.no_grad():
            tgt_all = sc.target_features(ctx)
            tgt = to_tensors(tgt_all, FEAT_KEYS, "cpu")
            memt = to_tensors(mem["feats"], MEM_KEYS, "cpu")
            extra = sc.overlap_index(ctx).features(firm, tgt_all["org"], tgt_all["area"], mem["rows"])
            pairs = pair_tensor(tgt, memt, torch.tensor([[float(len(mem["curves"]))]]), torch.from_numpy(extra))
            pred = model(pairs, torch.as_tensor(mem["curves"], dtype=torch.float32)).numpy().astype(np.float64)
            attention = model.weights(pairs).numpy().astype(np.float64)
        base = mem["curves"].mean(0)
        final = base[None, :] + lam * (pred - base[None, :])
        best = np.argmax(final, axis=1)
        ordered = np.sort(final, axis=1)
        prefix = f"firm{firm}"
        arrays[f"{prefix}.memory_attempt_id"] = pv.rounds["attempt_id"][mem["rows"]]
        # 비트까지 같아야 하는 배열은 바이트 지문만 둔다(정답 파일을 작게 둔다). 실수 허용 오차로 견줄 배열만 통째로 둔다.
        digests[f"{prefix}.curves"] = _digest(np.asarray(mem["curves"], dtype=np.float64))
        for key, value in mem["feats"].items():
            arrays[f"{prefix}.memory.{key}"] = np.asarray(value)
        digests[f"{prefix}.overlap"] = _digest(np.asarray(extra, dtype=np.float32))
        digests[f"{prefix}.pairs"] = _digest(pairs.numpy().astype(np.float32))
        arrays[f"{prefix}.predicted"] = pred
        arrays[f"{prefix}.multiples"] = (D.GRID[best]).astype(np.int64)
        arrays[f"{prefix}.seat_values"] = final[np.arange(len(best)), best]
        attention /= attention.sum(1, keepdims=True)
        for mix in (lam, MIXED_LAMBDA):
            first = np.argmax(base[None, :] + mix * (pred - base[None, :]), axis=1)
            round_weights = mix * attention + (1 - mix) / len(mem["rows"])
            tickets[f"{prefix}.lambda{round(mix * 100)}"] = research_tickets(
                ds, firm, np.asarray(mem["rows"], dtype=np.int64), round_weights, first
            ).astype(np.int16)
        summary["firms"][str(firm)] = {  # type: ignore[index]
            "memory": int(len(mem["rows"])),
            "smallest_margin": float((ordered[:, -1] - ordered[:, -2]).min()),
        }
    tgt_all = sc.target_features(Context(FIRMS[0], MONTH, 90, pv, targets))
    for key, value in tgt_all.items():
        arrays[f"target.{key}"] = np.asarray(value)
    summary.update(
        {
            "lambda": lam,
            "research_month_offset": month_offset,
            "model_sha256_source": "lab/forward/2026-12/FREEZE.json champion",
            "n_rounds": len(market["rounds"]),  # type: ignore[arg-type]
            "n_bids": len(market["bids"]),  # type: ignore[arg-type]
            "n_targets": len(market["targets"]),  # type: ignore[arg-type]
            "torch": torch.__version__,
            "sha256": digests,
        }
    )
    args.out_dir.mkdir(parents=True, exist_ok=True)
    (args.out_dir / "synthetic-market.json").write_text(
        _market_json({**market, "expected": summary}), encoding="utf-8", newline="\n"
    )
    np.savez_compressed(args.out_dir / "research-k2-expected.npz", **arrays)
    np.savez_compressed(args.out_dir / "research-tickets-expected.npz", **tickets)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
