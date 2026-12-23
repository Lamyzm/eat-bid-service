"""모듈 책임: 로컬 원문 레이크에서 품목 낱말 표의 정확도와 채우는 비율을 다시 잰다(ADR 0138의 숫자를 내는 명령).

정답은 eaT가 품목 칸을 채운 공고의 `MAIN_ITEMS`와, 품목 칸이 빈 공동구매 공고의 `ds_schList.ITEM_GB_NM`이다.
표를 고를 때 본 폴더(`dev`)와 보지 않은 폴더(`holdout`)를 나눠 재서 표를 데이터에 맞춘 효과를 뺀다. 결과에는
건수만 있고 공고번호·학교 이름은 싣지 않는다.

  uv run --project apps/dataplane python apps/dataplane/scripts/measure_item_reading.py \
    --lake <원문 폴더> --workers 4 --output measure.json
"""

from __future__ import annotations

import argparse
import gzip
import html
import json
import re
import sys
from collections import Counter
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from functools import partial
from pathlib import Path

from eatbid.core.auction_items import read_item_label
from eatbid.core.item_reading import ItemTextReading, read_item_text
from eatbid.core.item_words import ITEM_WORDS_VERSION
from eatbid.source.eat.code_schemes import AUCTION_ITEM_ATOMS

DEV_FOLDER_STEP = 6
"""표를 고를 때 본 폴더는 이름순으로 여섯 개마다 하나다. 바꾸면 dev와 holdout이 섞이므로 인자로 열지 않는다."""

_ROW = re.compile(r"<Row[^>]*>(.*?)</Row>", re.DOTALL)
_COLUMN = re.compile(r'<Col id="([^"]+)">(.*?)</Col>', re.DOTALL)


@dataclass(frozen=True, slots=True)
class Notice:
    """원문 하나에서 이 측정이 보는 칸이다. 업체·사업자번호 칸은 읽지 않는다."""

    opened_month: str
    official: frozenset[str]
    group_purchase: frozenset[str]
    line_label: str | None
    title: str
    limited: str


def _rows(text: str, dataset: str) -> list[dict[str, str]]:
    start = text.find(f'<Dataset id="{dataset}"')
    if start < 0:
        return []
    body = text[start : text.find("</Dataset>", start)]
    return [
        {name: html.unescape(value).strip() for name, value in _COLUMN.findall(row)}
        for row in _ROW.findall(body)
    ]


def _notice(path: Path) -> Notice | None:
    text = gzip.decompress(path.read_bytes()).decode("utf-8", "replace")
    info = next(iter(_rows(text, "ds_info")), None)
    if info is None:
        return None
    lines = _rows(text, "ds_itemList")
    schools = _rows(text, "ds_schList")
    return Notice(
        opened_month=info.get("OPNG_DT", "").replace("-", "")[:6],
        official=frozenset(read_item_label(info.get("MAIN_ITEMS")).atoms),
        group_purchase=frozenset(
            atom for row in schools for atom in read_item_label(row.get("ITEM_GB_NM")).atoms
        ),
        line_label=(lines[0].get("MLFD_CLASS_NM") or None) if lines else None,
        title=info.get("BID_NM", ""),
        limited=info.get("MN_TRMT_LMT_YN", ""),
    )


def _score(counts: Counter[str], key: str, reading: ItemTextReading, truth: frozenset[str]) -> None:
    counts[f"{key}|공고"] += 1
    if not reading.items:
        counts[f"{key}|못 읽음"] += 1
        return
    certainty = {item.atom: item.certainty for item in reading.items}
    for atom in AUCTION_ITEM_ATOMS:
        if atom in truth:
            counts[f"{key}|{atom}|정답"] += 1
        if atom in certainty:
            counts[f"{key}|{atom}|{certainty[atom]}"] += 1
            counts[f"{key}|{atom}|{certainty[atom]} 맞음"] += atom in truth


def _source(notice: Notice, line: ItemTextReading, title: ItemTextReading) -> str:
    if notice.group_purchase:
        return "공동구매 칸"
    if line.items:
        return "품목 내역"
    return "제목" if title.items else "모름"


def _compare(counts: Counter[str], key: str, notice: Notice, line: ItemTextReading, title: ItemTextReading) -> None:
    """품목 내역과 제목이 다를 때 어느 쪽이 정답에 가까운지 센다."""
    ours = {item.atom for item in line.items if item.certainty == "named"}
    theirs = {item.atom for item in title.items if item.certainty == "named"}
    if not ours or not theirs:
        return
    if ours == theirs:
        counts[f"{key}|내역 대 제목|같음"] += 1
        return
    shape = "겹침 없음" if not ours & theirs else "일부만 같음"
    near = [len(side & notice.official) / len(side | notice.official) for side in (ours, theirs)]
    winner = "내역이 가까움" if near[0] > near[1] else "제목이 가까움" if near[1] > near[0] else "같은 거리"
    counts[f"{key}|내역 대 제목|{shape}|{winner}"] += 1


def measure_folder(folder: Path, *, split: str) -> Counter[str]:
    """폴더 하나를 잰다. 셈은 더할 수 있는 건수만 내서 프로세스마다 나눠 돌려도 결과가 같다."""
    return count_notices((_notice(path) for path in sorted(folder.glob("*.xml.gz"))), split=split)


def count_notices(notices: Iterable[Notice | None], *, split: str) -> Counter[str]:
    """원문에서 뽑은 공고들의 건수를 센다. `None`은 `ds_info`가 없던 원문이다."""
    counts: Counter[str] = Counter()
    for notice in notices:
        if notice is None:
            counts["원문에 ds_info 없음"] += 1
            continue
        line, title = read_item_text(notice.line_label), read_item_text(notice.title)
        cohorts = ["전체 기간"]
        if "202602" <= notice.opened_month <= "202608":
            cohorts.append("2026-02~08")
        counts["개찰월 " + notice.opened_month] += 1
        if notice.official:
            if notice.line_label is not None:
                _score(counts, f"{split}|내역", line, notice.official)
                _compare(counts, split, notice, line, title)
            _score(counts, f"{split}|제목", title, notice.official)
        elif notice.group_purchase:
            _score(counts, f"{split}|제목(품목 칸 빔)", title, notice.group_purchase)
        for cohort in cohorts:
            counts[f"{cohort}|공고"] += 1
            if notice.official:
                continue
            counts[f"{cohort}|빈 공고"] += 1
            counts[f"{cohort}|빈 공고|MN_TRMT_LMT_YN={notice.limited or '없음'}"] += 1
            counts[f"{cohort}|빈 공고|품목 내역 있음"] += notice.line_label is not None
            counts[f"{cohort}|빈 공고|제목만으로 읽힘"] += bool(title.items)
            counts[f"{cohort}|빈 공고|출처 {_source(notice, line, title)}"] += 1
    return counts


def _folders(lake: Path) -> Iterable[tuple[Path, str]]:
    folders = sorted(path for path in lake.iterdir() if path.is_dir())
    return ((path, "dev" if index % DEV_FOLDER_STEP == 0 else "holdout") for index, path in enumerate(folders))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--lake", type=Path, required=True, help="폴더마다 <번호>.xml.gz가 든 원문 레이크")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--split", choices=("dev", "holdout", "all"), default="all")
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args()
    total: Counter[str] = Counter()
    chosen = [(path, split) for path, split in _folders(options.lake) if options.split in (split, "all")]
    with ProcessPoolExecutor(options.workers) as pool:
        futures = [pool.submit(partial(measure_folder, path, split=split)) for path, split in chosen]
        for future in futures:
            total.update(future.result())
    options.output.write_text(
        json.dumps(
            {"itemWordsVersion": ITEM_WORDS_VERSION, "folders": len(chosen), "counts": dict(sorted(total.items()))},
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
