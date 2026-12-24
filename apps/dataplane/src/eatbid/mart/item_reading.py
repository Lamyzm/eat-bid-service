"""모듈 책임: 품목 칸이 비었거나 옛 낱말인 공고의 글을 읽어 build의 `…_item_reading` 표에 넣고, 읽은 낱말 표와 모르는 낱말을 남긴다.

eaT 품목 다리표(`item_bridge`)를 먼저 채운 뒤에 부른다. 여기서 읽은 품목은 다리표에 넣지 않는다 — 자리 배정과 K2가
짐작한 품목을 eaT 품목으로 읽게 된다(ADR 0138 결정 1).
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Collection, Iterator
from typing import Any, Final, NamedTuple

from eatbid.core.item_reading import ReadItem
from eatbid.core.item_words import ITEM_WORDS_VERSION
from eatbid.core.notice_items import ItemSource, read_notice_items
from eatbid.mart.item_bridge import record_vocabulary_gap
from eatbid.source.eat.code_schemes import AUCTION_ITEM_SCHEME

ITEM_WORDS_GAP_NAMESPACE: Final = "eatbid:item-words"
"""모르는 낱말을 세는 체계 이름이다. eaT 품목 어휘의 빈틈(`eatbid:auction-item`)과 나눠야 그 경보가 울리지 않는다."""

_BATCH: Final = 20_000
"""한 번에 읽는 공고 수다. 회차 요약은 약 204만 줄이라(2026-12-09) 한꺼번에 받으면 제목만으로 수백 MB가 된다."""


class ReadingTarget(NamedTuple):
    """읽을 공고를 고르는 SQL과 읽은 품목을 넣는 SQL의 짝이다. 두 mart의 차이는 줄을 가리키는 열뿐이다."""

    select_sql: str
    insert_sql: str


# 품목 칸이 채워졌고 모두 아는 품목이면 읽을 것이 없다. 옛 낱말이 섞인 줄(`relabel`)만 다시 본다. 어느 줄이 그런지는
# 다리표를 채운 `read_item_label`이 정한다 — SQL에서 라벨을 쪼개면 쪼개는 규칙이 두 벌이 된다.
SNAPSHOT_READING: Final = ReadingTarget(
    select_sql="""
select snapshot.open_auction_snapshot_id, snapshot.item_label, revision.title
  from mart.open_auction_snapshot as snapshot
  join core.auction_revision as revision
    on revision.auction_revision_id = snapshot.terms_revision_id
 where snapshot.build_id = %(build_id)s
   and snapshot.open_auction_snapshot_id > %(after)s
   and (snapshot.item_label is null or snapshot.open_auction_snapshot_id = any(%(relabel)s::bigint[]))
 order by snapshot.open_auction_snapshot_id
 limit %(limit)s
""",
    insert_sql="""
insert into mart.open_auction_snapshot_item_reading (
  open_auction_snapshot_id, item_code_value_id, source, certainty, word
)
select reading.key, value.code_value_id, reading.source, reading.certainty, reading.word
  from unnest(%(keys)s::bigint[], %(codes)s::text[], %(sources)s::text[], %(certainties)s::text[], %(words)s::text[])
       as reading(key, code, source, certainty, word)
  join core.code_value as value on value.code = reading.code
  join core.code_scheme as scheme
    on scheme.code_scheme_id = value.code_scheme_id and scheme.namespace = %(namespace)s
on conflict do nothing
""",
)

SUMMARY_READING: Final = ReadingTarget(
    select_sql="""
select summary.auction_attempt_id, summary.item_label, revision.title
  from mart.org_round_summary as summary
  join core.auction_revision as revision
    on revision.auction_revision_id = summary.auction_revision_id
 where summary.build_id = %(build_id)s
   and summary.auction_attempt_id > %(after)s
   and (summary.item_label is null or summary.auction_attempt_id = any(%(relabel)s::bigint[]))
 order by summary.auction_attempt_id
 limit %(limit)s
""",
    insert_sql="""
insert into mart.org_round_summary_item_reading (
  build_id, auction_attempt_id, item_code_value_id, source, certainty, word
)
select %(build_id)s, reading.key, value.code_value_id, reading.source, reading.certainty, reading.word
  from unnest(%(keys)s::bigint[], %(codes)s::text[], %(sources)s::text[], %(certainties)s::text[], %(words)s::text[])
       as reading(key, code, source, certainty, word)
  join core.code_value as value on value.code = reading.code
  join core.code_scheme as scheme
    on scheme.code_scheme_id = value.code_scheme_id and scheme.namespace = %(namespace)s
on conflict do nothing
""",
)

# 같은 build를 다시 채우면 줄이 이미 있다. 재개는 이 줄과 읽은 품목을 먼저 지우므로(`postgres_repository`) 두 낱말 표의 결과가 섞이지 않는다.
_INSERT_BUILD_WORDS_SQL: Final = """
insert into mart.build_item_words (build_id, words_version) values (%s, %s)
on conflict on constraint build_item_words_pkey do nothing
"""


def fill_item_readings(
    cursor: Any, *, build_id: int, target: ReadingTarget, relabel: Collection[int]
) -> None:
    """이 build에서 eaT 품목이 모자란 공고를 모두 읽어 넣는다.

    같은 build에 다시 돌리면 같은 줄이 나오므로 재개한 빌드가 결과를 바꾸지 않는다. 시드에 없는 품목은 줄이 생기지
    않으며 다리표와 같은 규칙이다.

    읽어 낸 품목이 하나도 없어도 읽은 낱말 표는 남긴다. 그 줄이 없으면 화면이 "글이 품목을 말하지 않았다"와 "아직 읽지
    않았다"를 나누지 못한다(ADR 0138 결정 11).
    """
    gap: Counter[str] = Counter()
    for batch in _batches(cursor, build_id=build_id, target=target, relabel=relabel):
        readings: list[tuple[int, ItemSource, ReadItem]] = []
        for key, item_label, title in batch:
            reading = read_notice_items(item_label=item_label, title=title)
            gap.update(reading.unknown)
            if reading.source is not None:
                readings.extend((key, reading.source, item) for item in reading.items)
        if readings:
            cursor.execute(target.insert_sql, _columns(readings, build_id=build_id))
    record_vocabulary_gap(cursor, build_id=build_id, namespace=ITEM_WORDS_GAP_NAMESPACE, gap=gap)
    cursor.execute(_INSERT_BUILD_WORDS_SQL, (build_id, ITEM_WORDS_VERSION))


def _batches(
    cursor: Any, *, build_id: int, target: ReadingTarget, relabel: Collection[int]
) -> Iterator[list[tuple[int, str | None, str | None]]]:
    """`(줄, 품목 칸, 제목)`을 정해진 수만큼씩 낸다."""
    after = 0
    while True:
        cursor.execute(
            target.select_sql,
            {"build_id": build_id, "after": after, "relabel": list(relabel), "limit": _BATCH},
        )
        rows = cursor.fetchall()
        if not rows:
            return
        after = int(rows[-1][0])
        yield [(int(key), item_label, title) for key, item_label, title in rows]


def _columns(
    readings: list[tuple[int, ItemSource, ReadItem]], *, build_id: int
) -> dict[str, object]:
    """열마다 배열 하나로 묶는다. 회차 요약은 build마다 약 100만 줄이라 한 줄씩 넣으면 왕복만 수 분이다."""
    return {
        "build_id": build_id,
        "namespace": AUCTION_ITEM_SCHEME,
        "keys": [key for key, _, _ in readings],
        "sources": [source for _, source, _ in readings],
        "codes": [item.atom for _, _, item in readings],
        "certainties": [item.certainty for _, _, item in readings],
        "words": [item.word for _, _, item in readings],
    }
