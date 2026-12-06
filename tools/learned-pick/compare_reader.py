"""모듈 책임: dataplane 학습 맞춤 읽기 질의(`learned_pick/reader.py`)가 운영 core에서 고른 지난 공고·투찰이 연구 채점대의 동결 자료와
공고마다 같은지 대조한다.

운영 DB에는 연구 받기 통로(`stage1-harness/pull/db.py`, 읽기 전용 세션·statement_timeout 280s·한 번에 질의 하나)로만 묻는다.
질의 글은 `reader._PAST_ROUNDS_SQL`을 그대로 import해 매개변수만 글자로 넣고, 투찰은 줄 대신 공고마다 (수, 최소, 최대, 합)으로 묶어
받는다 — 여섯 달 투찰 수백만 줄을 kubectl exec 출력으로 받으면 오류 없이 잘린다. 행마다 서버 count를 함께 받아 잘림을 잡는다.

연구 자료는 2026-12-05에 받은 것이고 운영 DB는 지금이다. 그 사이 새 관측이 들어온 공고는 다를 수 있으므로, 어긋난 공고마다 고른
특징 개정본의 관측 번호를 함께 적고 같은 달 일치 공고의 가장 큰 관측 번호와 견준다(관측 번호는 받은 순서대로 커진다). 받기 통로의
api 역할은 ingest를 못 읽으므로 받은 시각 대신 번호를 쓴다.

사용(이 저장소의 dataplane 환경):
  uv run --project apps/dataplane python tools/learned-pick/compare_reader.py --out <폴더> [--month 2026-12] [--refresh]
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import sys
from collections import Counter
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
    RESEARCH,
    load_dataset,
)
from eatbid.learned_pick.grid import WINDOW_MONTHS
from eatbid.learned_pick.market import month_index_of, month_name_of
from eatbid.learned_pick.observable import CODE_COLUMNS
from eatbid.learned_pick.reader import _PAST_ROUNDS_SQL, kst_month_start

sys.path.insert(0, str(RESEARCH / "stage1-harness" / "pull"))

FIELDS = (
    "base_amount",
    "announced_kst",
    "deadline_kst",
    "opened_kst",
    "purchaser_organization_id",
    *CODE_COLUMNS,
    "has_category_label",
)


def _render(sql: str, params: dict[str, str]) -> str:
    for key, value in params.items():
        sql = sql.replace(f"%({key})s", f"'{value}'::timestamptz")
    assert "%(" not in sql, "남은 매개변수가 있다"
    return sql


def month_query(award_month_index: int, round_month_index: int) -> str:
    """운영 읽기 질의(창 M−6~M−1) 그대로에서 개찰 달 하나의 공고만 남기고, 투찰을 공고마다 묶는다."""
    first = award_month_index - 2 * WINDOW_MONTHS
    rounds = _render(
        _PAST_ROUNDS_SQL,
        {
            "opened_from": kst_month_start(first - 1),
            "round_from": kst_month_start(first),
            "round_before": kst_month_start(award_month_index),
        },
    ).rstrip()
    assert rounds.endswith("order by p.auction_attempt_id")
    rounds = rounds[: -len("order by p.auction_attempt_id")]
    return f"""
with rounds as ({rounds})
select q.*, count(*) over () as server_rows,
       (select rv.observation_id from core.auction_revision rv
         where rv.auction_revision_id = q.auction_revision_id) as feature_observation_id,
       agg.n_bids, agg.min_value, agg.max_value, agg.sum_value
  from rounds q
  left join lateral (
    select count(*) as n_bids,
           min(round((b.bid_rate / r.floor_rate) * (r.planned_amount / r.base_amount), 8)) as min_value,
           max(round((b.bid_rate / r.floor_rate) * (r.planned_amount / r.base_amount), 8)) as max_value,
           sum(round((b.bid_rate / r.floor_rate) * (r.planned_amount / r.base_amount), 8)) as sum_value
      from core.bid_submission b
      join core.auction_revision r using (auction_revision_id)
     where b.auction_revision_id = q.bid_revision_id and b.bid_rate > 0 and b.bid_rate < 200
  ) agg on true
 where q.round_month_index = {round_month_index}
 order by q.auction_attempt_id
"""


def pull_month(
    out: Path, award: int, month: int, refresh: bool
) -> list[dict[str, str]]:
    path = out / f"ours-{month_name_of(month)}.csv"
    if refresh or not path.exists():
        from db import copy  # 연구 읽기 전용 통로(운영 DB, 한 번에 하나)

        body = copy(month_query(award, month))
        path.write_bytes(body)
    rows = list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))
    server = {int(row["server_rows"]) for row in rows}
    if rows and server != {len(rows)}:
        raise SystemExit(
            f"{month_name_of(month)}: 받은 {len(rows)}줄, 서버 count {server} — 잘렸다"
        )
    return rows


def _ours(row: dict[str, str]) -> dict[str, Any]:
    return {
        "base_amount": float(row["base_amount"]),
        "announced_kst": row["announced_kst"] or None,
        "deadline_kst": row["deadline_kst"] or None,
        "opened_kst": row["opened_kst"] or None,
        "purchaser_organization_id": -1
        if row["purchaser_organization_id"] == ""
        else int(row["purchaser_organization_id"]),
        **{c: (row[c] or None) for c in CODE_COLUMNS},
        "has_category_label": row["has_category_label"] == "t",
    }


def _research(ds: Any, i: int) -> dict[str, Any]:
    r = ds.rounds

    def text(value: Any) -> str | None:
        return None if value is None or value == "" else str(value)

    return {
        "base_amount": float(r["base_amount"][i]),
        "announced_kst": text(r["announced_kst"][i]),
        "deadline_kst": text(r["deadline_kst"][i]),
        "opened_kst": text(r["opened_kst"][i]),
        "purchaser_organization_id": int(r["purchaser_organization_id"][i]),
        **{c: text(r[c][i]) for c in CODE_COLUMNS},
        "has_category_label": bool(r["has_category_label"][i]),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--month", default="2026-12")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    freeze = json.loads(
        (FORWARD / args.month / "FREEZE.json").read_text(encoding="utf-8")
    )
    ds = load_dataset(FORWARD / "harness-v2" / "cache" / freeze["data"]["dataset"])
    offset = month_index_of(FIRST_RESEARCH_MONTH)
    award = month_index_of(args.month)
    r, b = ds.rounds, ds.bids
    months = np.asarray(r["month_index"], dtype=np.int64) + offset
    summary: dict[str, Any] = {
        "month": args.month,
        "dataset": freeze["data"]["dataset"],
        "months": {},
    }
    for month in range(award - 2 * WINDOW_MONTHS, award):
        rows = pull_month(args.out, award, month, args.refresh)
        ours = {int(row["auction_attempt_id"]): row for row in rows}
        index = {
            int(r["attempt_id"][i]): int(i)
            for i in np.flatnonzero(
                (months == month) & (np.asarray(r["floor_rate"]) == 90)
            ).tolist()
        }
        both = sorted(set(ours) & set(index))
        field_diff: Counter[str] = Counter()
        bid_diff = 0
        mismatched: set[int] = set()
        examples: list[dict[str, Any]] = []
        for attempt in both:
            row, i = ours[attempt], index[attempt]
            mine, theirs = _ours(row), _research(ds, i)
            fields = [f for f in FIELDS if mine[f] != theirs[f]]
            s, e = int(r["bid_start"][i]), int(r["bid_end"][i])
            values = np.asarray(b["value"][s:e], dtype=np.float64)
            n = int(row["n_bids"] or 0)
            same_bids = n == len(values) and (
                n == 0
                or (
                    float(row["min_value"]) == float(values.min())
                    and float(row["max_value"]) == float(values.max())
                    and math.isclose(
                        float(Decimal(row["sum_value"])),
                        float(values.sum()),
                        abs_tol=1e-6,
                    )
                )
            )
            field_diff.update(fields)
            if not same_bids:
                bid_diff += 1
            if fields or not same_bids:
                mismatched.add(attempt)
            if (fields or not same_bids) and len(examples) < 20:
                examples.append(
                    {
                        "attempt_id": attempt,
                        "fields": {f: [mine[f], theirs[f]] for f in fields},
                        "bids": [n, len(values)],
                        "feature_observation_id": int(row["feature_observation_id"]),
                    }
                )
        only_ours = sorted(set(ours) - set(index))
        only_research = sorted(set(index) - set(ours))
        summary["months"][month_name_of(month)] = {
            "ours": len(ours),
            "research": len(index),
            "both": len(both),
            "only_ours": len(only_ours),
            "only_research": len(only_research),
            "max_identical_observation_id": max(
                (
                    int(ours[a]["feature_observation_id"])
                    for a in both
                    if a not in mismatched
                ),
                default=None,
            ),
            "field_mismatch": dict(field_diff),
            "bid_mismatch": bid_diff,
            "identical": len(both) - len(mismatched),
            "examples": examples,
            "only_ours_sample": [
                {
                    "attempt_id": a,
                    "feature_observation_id": int(ours[a]["feature_observation_id"]),
                }
                for a in only_ours[:10]
            ],
            "only_research_sample": only_research[:10],
        }
        line = {
            k: v
            for k, v in summary["months"][month_name_of(month)].items()
            if not k.endswith("sample") and k != "examples"
        }
        print(month_name_of(month), line, flush=True)
    (args.out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
