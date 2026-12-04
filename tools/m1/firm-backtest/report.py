"""모듈 책임: 받은 행 파일로 업체·같은 집 두 업체를 달마다 채점해 재현 기록(JSON)과 사람이 읽는 표(Markdown)를 쓴다.

표에는 AGENTS 7이 요구하는 표본 수·기간·원본 실행(행 파일 기록)·계산 버전·산출 시각을 함께 남긴다.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from market_pick import load_distribution, load_method
from scoring import KINDS, load_rows, month_range, score_firm, score_household


def _counts(counts: dict | None) -> str:
    return "·".join(str(counts[k]) for k in KINDS) if counts else "—"


def firm_table(name: str, records: list[dict], labels: dict[int, str]) -> list[str]:
    lines = [f"### {name}", "",
             "| 달 | 고른 값 | 기준 공고 | 넣은 공고 | 우리 값 딴다·밀림·미달 | 실제 딴다·밀림·미달 | 운 기대 | 그달 배치 기대 | 고를 때 기대/월 | 미달 거리 | 밀림 차이 | 바로 아래 0.3%p 경쟁(공고당, 창→그달) | 그달 바로 아래 업체 |",
             "|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    total = {"model": dict.fromkeys(KINDS, 0), "actual": dict.fromkeys(KINDS, 0), "luck": 0.0, "realized": 0.0}
    for r in records:
        value = f"{r['value_pct']}%" if r.get("value_pct") is not None else f"없음({r.get('closed')})"
        top = ", ".join(f"{labels.get(p, p)} {n}" for p, n in r.get("neighbors_top", [])) or "—"
        crowd = (f"{r['neighbors_per_round_basis']}→{r['neighbors_per_round_target']}"
                 if r.get("neighbors_per_round_target") is not None else "—")
        lines.append(
            f"| {r['month']} | {value} | {r['basis_rounds']} | {r['bids']} | {_counts(r.get('model'))} | {_counts(r['actual'])} "
            f"| {r['luck']} | {r.get('realized_expected', '—')} | {r.get('in_sample_expected_per_month', '—')} "
            f"| {r.get('miss_gap_median_pp') or '—'} | {r.get('push_gap_median_pp') or '—'} | {crowd} | {top} |")
        for kind in KINDS:
            total["actual"][kind] += r["actual"][kind]
            if r.get("model"):
                total["model"][kind] += r["model"][kind]
        total["luck"] += r["luck"]
        total["realized"] += r.get("realized_expected") or 0.0
    lines.append(f"| 합계 | | | {sum(r['bids'] for r in records)} | {_counts(total['model'])} | {_counts(total['actual'])} "
                 f"| {total['luck']:.2f} | {total['realized']:.2f} | | | | | |")
    return lines + [""]


def household_table(name: str, records: list[dict]) -> list[str]:
    lines = [f"### {name} (한 계정 두 장)", "",
             "| 달 | 1번·2번·한 곳 값 | 기준 공고 | 공고 | 우리 값 집 낙찰 | 실제 집 낙찰 | 운 기대 | 그달 배치 기대 | 고를 때 기대/월 |",
             "|---|---|---|---|---|---|---|---|---|"]
    for r in records:
        values = f"{r['low_pct']}·{r['high_pct']}·{r['single_pct']}%" if "low_pct" in r else f"없음({r.get('closed')})"
        lines.append(f"| {r['month']} | {values} | {r['basis_rounds']} | {r['auctions']} | {r.get('model_wins', '—')} "
                     f"| {r['actual_wins']} | {r['luck']} | {r.get('realized_expected', '—')} | {r.get('in_sample_expected_per_month', '—')} |")
    return lines + [""]


def main(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(description="업체별 맞춤 값을 표본 밖으로 채점한다")
    parser.add_argument("--rows", type=Path, required=True, help="pull.py가 쓴 rows-*.csv")
    parser.add_argument("--firm", type=int, action="append", default=[], help="한 장으로 채점할 업체(반복)")
    parser.add_argument("--household", action="append", default=[], help="두 장으로 채점할 '1번,2번' 업체 쌍(반복)")
    parser.add_argument("--from", dest="first", required=True)
    parser.add_argument("--through", required=True)
    parser.add_argument("--out", type=Path, help="결과 JSON·Markdown을 쓸 폴더(기본: 행 파일 옆)")
    args = parser.parse_args(argv)

    method, distribution = load_method(), load_distribution()
    rounds, labels = load_rows(args.rows)
    months = month_range(args.first, args.through)
    pulled = args.rows.with_suffix(".json")
    meta = {"rows_file": str(args.rows), "pull": json.loads(pulled.read_text(encoding="utf-8")) if pulled.exists() else None,
            "method_version": method.version, "distribution_version": distribution.version,
            "window_months": method.window_months, "minimum_rounds": method.minimum_rounds,
            "months": months, "produced_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    result = {"meta": meta, "firms": {}, "households": {}}
    lines = [f"# 업체별 맞춤 값 표본 밖 채점 {months[0]}~{months[-1]}", "",
             f"방법 {method.version} · 분포 {distribution.version} · 창 {method.window_months}개월 · 최소 {method.minimum_rounds}공고 · "
             f"산출 {meta['produced_at']} · 행 파일 `{args.rows.name}`", ""]
    for firm in args.firm:
        records = [score_firm(rounds, firm, month, method, distribution) for month in months]
        name = f"{labels.get(firm, firm)} ({firm})"
        result["firms"][name] = records
        lines += firm_table(name, records, labels)
    for pair in args.household:
        first, second = (int(v) for v in pair.split(","))
        records = [score_household(rounds, (first, second), month, method, distribution) for month in months]
        name = f"{labels.get(first, first)}+{labels.get(second, second)}"
        result["households"][name] = records
        lines += household_table(name, records)

    out = args.out or args.rows.parent
    out.mkdir(parents=True, exist_ok=True)
    stem = f"score-{months[0]}-{months[-1]}"
    (out / f"{stem}.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / f"{stem}.md").write_text("\n".join(lines), encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main(sys.argv[1:])
