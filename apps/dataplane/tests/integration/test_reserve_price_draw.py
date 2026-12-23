"""추첨 후보가 개정본당 한 줄로 앉고, 그 표가 생기기 전 공고는 옮기기가 투영과 같은 줄을 만드는지 실제 PostgreSQL에서
확인한다(#1293, ADR 0134)."""

from __future__ import annotations

import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from typing import LiteralString
from uuid import uuid4

import psycopg
import pytest

from eatbid.core.repository import (
    ProjectionContractError,
    ProjectionTransactionScopeError,
)
from eatbid.core.reserve_price_backfill import (
    ESTIMATED_BYTES_PER_DRAW,
    ReservePriceBackfillProgress,
    backfill_reserve_price_draws,
)
from eatbid.pipeline.project import project_publication

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_normalize_validate import BUILD_SHA
from .test_project import ACTIVATED_AT
from .test_project_v2 import ROSTER_FIXTURE, publish_v2_observation

NO_DRAW_FIXTURE = Path(ROSTER_FIXTURE).with_name("bid-detail-no-roster.xml")

_DRAW = "select * from core.reserve_price_draw where auction_revision_id = %s"

# 비교 기준은 개정본이 가리키는 정규화 기록이다. 같은 자리의 번호·배율·금액·뽑힘 표시여야 한다.
_CANDIDATES_AND_RECORD = """
select candidate.ordinal, candidate.sequence, candidate.ratio, candidate.amount, selection.code,
       observed.value ->> 'sequence', (observed.value #>> '{ratio,value}')::numeric,
       (observed.value #>> '{amount,amount}')::numeric, observed.value #>> '{chosen,code}'
  from core.reserve_price_draw draw
  join core.auction_revision revision using (auction_revision_id)
  join ingest.normalized_record record using (normalized_record_id)
  cross join lateral unnest(draw.candidate_sequences, draw.candidate_ratios, draw.candidate_amounts,
                            draw.selection_code_value_ids)
    with ordinality as candidate(sequence, ratio, amount, selection_id, ordinal)
  join core.code_value selection on selection.code_value_id = candidate.selection_id
  join lateral jsonb_array_elements(record.normalized_payload #> '{reservePriceDraw,candidates}')
    with ordinality as observed(value, ordinal) on observed.ordinal = candidate.ordinal
 where draw.auction_revision_id = %s
 order by candidate.ordinal
"""


def _publish(services: PipelineServices, fixture: Path = ROSTER_FIXTURE) -> int:
    """같은 원본을 새 관측으로 발행하고 그 개정본 id를 돌려준다."""
    revision_id, _ = _publish_with_publication(services, fixture)
    return revision_id


def _publish_with_publication(
    services: PipelineServices, fixture: Path, *, external_bid_id: str | None = None
):
    """`external_bid_id`를 주지 않으면 부를 때마다 새 공고다. 같은 값을 주면 그 공고의 새 개정본이 된다."""
    publication_id, _ = publish_v2_observation(
        services, fixture.read_bytes(), external_bid_id=external_bid_id
    )
    _project(services, publication_id)
    ((revision_id,),) = fetch_all(
        services, "select max(auction_revision_id) from core.auction_revision"
    )
    return int(revision_id), publication_id


def _project(services: PipelineServices, publication_id):
    return project_publication(
        publication_id=publication_id,
        projector_version=BUILD_SHA,
        activated_at=ACTIVATED_AT,
        repository=services.projection_repository,
    )


def _execute(
    services: PipelineServices, sql: LiteralString, parameters: tuple = ()
) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(sql, parameters)


@pytest.fixture
def forgotten(pipeline_services: PipelineServices) -> Iterator[PipelineServices]:
    """표가 생기기 전에 공개한 DB를 흉내 낸다. 시험 DB는 세션이 함께 쓰므로 지운 줄은 끝날 때 그대로 돌려놓는다."""
    saved = fetch_all(pipeline_services, "select * from core.reserve_price_draw")
    yield pipeline_services
    for row in saved:
        _execute(
            pipeline_services,
            "insert into core.reserve_price_draw values (%s, %s, %s, %s, %s, %s, %s, %s)"
            " on conflict (auction_revision_id) do nothing",
            row,
        )


def _copy(services: PipelineServices, **options):
    return backfill_reserve_price_draws(services.connection, mode="copy", **options)


# 옮기기가 채워야 할 공고다. 가장 새 개정본의 정규화 기록에 후보가 있는 공고를 옮기기와 따로 센다.
_AUCTIONS_WITH_CANDIDATES = """
select count(*) from core.auction_attempt attempt
  cross join lateral (
    select revision.normalized_record_id from core.auction_revision revision
     where revision.auction_attempt_id = attempt.auction_attempt_id
     order by revision.observation_id desc, revision.auction_revision_id desc limit 1
  ) latest
  join ingest.normalized_record record using (normalized_record_id)
 where jsonb_array_length(record.normalized_payload #> '{reservePriceDraw,candidates}') > 0
"""


def test_발행은_추첨_후보를_정규화_기록과_같은_순서와_값으로_한_줄에_남긴다(
    pipeline_services: PipelineServices,
) -> None:
    revision_id = _publish(pipeline_services)

    rows = fetch_all(pipeline_services, _CANDIDATES_AND_RECORD, (revision_id,))

    assert len(rows) == 15
    assert [row[1:5] for row in rows] == [row[5:9] for row in rows]
    assert sorted(row[4] for row in rows).count("Y") == 4


def test_추첨_블록이_없는_공고는_빈_줄이_아니라_줄이_없다(
    pipeline_services: PipelineServices,
) -> None:
    revision_id = _publish(pipeline_services, NO_DRAW_FIXTURE)

    assert fetch_all(pipeline_services, _DRAW, (revision_id,)) == []


def test_옮기기_전_개정본을_재검증하면_줄이_없어도_충돌이_아니고_줄이_다르면_끊는다(
    forgotten: PipelineServices,
) -> None:
    """이미 공개한 발행의 재검증은 넣지 않고 견주기만 한다. 배포 직후에는 옛 발행 모두 줄이 없다."""
    revision_id, publication_id = _publish_with_publication(forgotten, ROSTER_FIXTURE)
    _execute(
        forgotten,
        "delete from core.reserve_price_draw where auction_revision_id = %s",
        (revision_id,),
    )

    assert _project(forgotten, publication_id).reserve_price_draws_inserted == 0
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == []

    _copy(forgotten)
    _project(forgotten, publication_id)
    _execute(
        forgotten,
        "update core.reserve_price_draw set candidate_amounts[1] = 1 where auction_revision_id = %s",
        (revision_id,),
    )
    with pytest.raises(ProjectionContractError, match="reserve price draw conflicts"):
        _project(forgotten, publication_id)
    _execute(
        forgotten,
        "delete from core.reserve_price_draw where auction_revision_id = %s",
        (revision_id,),
    )


def test_옮기기는_투영과_같은_줄을_만들고_다시_돌리면_아무것도_바꾸지_않는다(
    forgotten: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    revision_id = _publish(forgotten)
    without_draw = _publish(forgotten, NO_DRAW_FIXTURE)
    projected = fetch_all(forgotten, _DRAW, (revision_id,))
    _execute(forgotten, "delete from core.reserve_price_draw")
    ((total,),) = fetch_all(forgotten, _AUCTIONS_WITH_CANDIDATES)
    progress: list[ReservePriceBackfillProgress] = []

    first = _copy(forgotten, batch_auctions=1, on_progress=progress.append)

    assert len(projected) == 1
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == projected
    assert fetch_all(forgotten, _DRAW, (without_draw,)) == []
    assert first.draws == total
    assert first.auctions_without_candidates >= 1
    assert progress[-1].draws == total
    assert progress[-1].last_auction_id == progress[-1].max_auction_id
    assert len(progress) > 1
    assert (
        forgotten.connection.info.transaction_status
        is psycopg.pq.TransactionStatus.IDLE
    )
    # 다른 연결에서도 보여야 커밋한 것이다. 묶음마다 나눠 커밋하는지는 아래 중간에 멈추는 시험이 본다.
    with migrated_db.connect() as other, other.cursor() as cursor:
        cursor.execute("select count(*) from core.reserve_price_draw")
        assert cursor.fetchone() == (total,)

    second = _copy(forgotten)

    assert second.draws == 0
    assert second.auctions_without_candidates == first.auctions_without_candidates
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == projected


def test_옮기기는_공고마다_가장_새_개정본만_채우고_되풀이해_받은_옛_개정본은_두고_간다(
    forgotten: PipelineServices,
) -> None:
    """같은 공고를 다시 수집할 때마다 개정본이 생긴다. 화면은 가장 새 것만 읽으므로 나머지까지 옮기면 같은 추첨만 는다."""
    external_bid_id = uuid4().hex
    older, _ = _publish_with_publication(
        forgotten, ROSTER_FIXTURE, external_bid_id=external_bid_id
    )
    newest, _ = _publish_with_publication(
        forgotten, ROSTER_FIXTURE, external_bid_id=external_bid_id
    )
    _execute(forgotten, "delete from core.reserve_price_draw")

    _copy(forgotten)

    assert fetch_all(forgotten, _DRAW, (older,)) == []
    assert len(fetch_all(forgotten, _DRAW, (newest,))) == 1


def test_먼저_받은_관측을_나중에_투영해도_나중에_받은_관측의_개정본을_옮긴다(
    forgotten: PipelineServices,
) -> None:
    """개정본 번호는 투영한 순서다. 번호로 고르면 화면이 읽는 개정본과 달라진다(ADR 0065)."""
    external_bid_id = uuid4().hex
    sealed = [
        publish_v2_observation(
            forgotten, ROSTER_FIXTURE.read_bytes(), external_bid_id=external_bid_id
        )[0]
        for _ in range(2)
    ]
    for publication_id in reversed(sealed):
        _project(forgotten, publication_id)
    revisions = fetch_all(
        forgotten,
        "select auction_revision_id from core.auction_revision revision"
        " join core.auction_attempt attempt using (auction_attempt_id)"
        " where attempt.external_bid_id = %s order by revision.observation_id",
        (external_bid_id,),
    )
    ((first_observed,), (last_observed,)) = revisions
    assert first_observed > last_observed
    _execute(forgotten, "delete from core.reserve_price_draw")

    _copy(forgotten)

    assert fetch_all(forgotten, _DRAW, (first_observed,)) == []
    assert len(fetch_all(forgotten, _DRAW, (last_observed,))) == 1


def test_세어_보기는_옮길_줄_수와_크기만_답하고_아무것도_쓰지_않는다(
    forgotten: PipelineServices,
) -> None:
    _publish(forgotten)
    _publish(forgotten, NO_DRAW_FIXTURE)
    _execute(forgotten, "delete from core.reserve_price_draw")

    counted = backfill_reserve_price_draws(forgotten.connection, mode="count")

    assert fetch_all(forgotten, "select count(*) from core.reserve_price_draw") == [
        (0,)
    ]
    copied = _copy(forgotten)
    assert counted.draws == copied.draws > 0
    assert counted.auctions_without_candidates == copied.auctions_without_candidates
    assert counted.to_document() == {
        "mode": "count",
        "opened_from": "all",
        "draws": copied.draws,
        "auctions_without_candidates": copied.auctions_without_candidates,
        "estimated_bytes": copied.draws * ESTIMATED_BYTES_PER_DRAW,
    }
    assert backfill_reserve_price_draws(forgotten.connection, mode="count").draws == 0


def test_개찰일을_주면_한국_시간으로_그날_0시부터_열리는_공고만_옮기고_날짜_없이_다시_부르면_나머지를_채운다(
    forgotten: PipelineServices,
) -> None:
    midnight = _publish(forgotten)
    just_before = _publish(forgotten)
    unknown = _publish(forgotten)
    _execute(forgotten, "delete from core.reserve_price_draw")
    since = date(2031, 5, 2)

    with _opened_at(
        forgotten,
        {
            midnight: "2031-05-02T00:00:00+09:00",
            just_before: "2031-05-01T23:59:59+09:00",
            unknown: None,
        },
    ):
        counted = backfill_reserve_price_draws(
            forgotten.connection, mode="count", opened_from=since
        )
        recent = _copy(forgotten, opened_from=since)

        assert counted.draws == recent.draws == 1
        assert recent.to_document()["opened_from"] == "2031-05-02"
        assert len(fetch_all(forgotten, _DRAW, (midnight,))) == 1
        assert fetch_all(forgotten, _DRAW, (just_before,)) == []
        _copy(forgotten)
        assert len(fetch_all(forgotten, _DRAW, (just_before,))) == 1
        assert len(fetch_all(forgotten, _DRAW, (unknown,))) == 1


@contextmanager
def _opened_at(
    services: PipelineServices, opened: dict[int, str | None]
) -> Iterator[None]:
    """개정본들의 개찰 예정 시각을 바꿔 두고 끝나면 원래 값으로 돌려놓는다. 이 DB는 다른 시험도 읽는다."""
    change = (
        "update core.auction_revision set opened_at = %s where auction_revision_id = %s"
    )
    original = fetch_all(
        services,
        "select opened_at, auction_revision_id from core.auction_revision"
        " where auction_revision_id = any(%s)",
        (list(opened),),
    )
    for revision_id, value in opened.items():
        _execute(services, change, (value, revision_id))
    try:
        yield
    finally:
        for row in original:
            _execute(services, change, row)


def test_옮기기는_이미_있는_줄을_고치지_않는다(forgotten: PipelineServices) -> None:
    revision_id = _publish(forgotten)
    version = (
        "select xmin::text from core.reserve_price_draw where auction_revision_id = %s"
    )
    before = fetch_all(forgotten, version, (revision_id,))

    _copy(forgotten)

    assert fetch_all(forgotten, version, (revision_id,)) == before


@contextmanager
def _first_candidate_changed(
    services: PipelineServices, revision_id: int, *, field: str, value: str | None
) -> Iterator[None]:
    """그 개정본이 가리키는 정규화 기록의 첫 후보 한 칸을 바꿔 두고 끝나면 되돌린다."""
    path = ["reservePriceDraw", "candidates", "0", *field.split(".")]
    ((original,),) = fetch_all(
        services,
        """
        select record.normalized_payload #>> %s
          from ingest.normalized_record record join core.auction_revision revision
         using (normalized_record_id) where revision.auction_revision_id = %s
        """,
        (path, revision_id),
    )
    change = """
        update ingest.normalized_record record
           set normalized_payload = jsonb_set(
             normalized_payload, %s, coalesce(to_jsonb(%s::text), 'null'::jsonb))
          from core.auction_revision revision
         where revision.normalized_record_id = record.normalized_record_id
           and revision.auction_revision_id = %s
    """
    _execute(services, change, (path, value, revision_id))
    try:
        yield
    finally:
        _execute(services, change, (path, original, revision_id))


def test_모르는_뽑힘_표시도_투영처럼_코드값으로_남기고_멈추지_않는다(
    forgotten: PipelineServices,
) -> None:
    """뽑히지 않음으로 메우지도, 그 묶음에서 멈추지도 않는다. 투영도 처음 보는 코드를 코드값으로 남긴다."""
    revision_id = _publish(forgotten)
    _execute(
        forgotten,
        "delete from core.reserve_price_draw where auction_revision_id = %s",
        (revision_id,),
    )
    with _first_candidate_changed(
        forgotten, revision_id, field="chosen.code", value="Z"
    ):
        _copy(forgotten)

        rows = fetch_all(forgotten, _CANDIDATES_AND_RECORD, (revision_id,))
        assert [row[4] for row in rows] == [row[8] for row in rows]
        assert rows[0][4] == "Z"
    _execute(
        forgotten,
        "delete from core.reserve_price_draw where auction_revision_id = %s",
        (revision_id,),
    )


def test_금액이_빈_후보가_있으면_그_묶음에서_멈추고_고친_뒤_다시_돌리면_남은_것만_채운다(
    forgotten: PipelineServices,
) -> None:
    kept = _publish(forgotten)
    broken = _publish(forgotten)
    _execute(forgotten, "delete from core.reserve_price_draw")
    version = (
        "select xmin::text from core.reserve_price_draw where auction_revision_id = %s"
    )
    with _first_candidate_changed(forgotten, broken, field="amount.amount", value=None):
        with pytest.raises(
            psycopg.errors.CheckViolation, match="reserve_price_draw_candidates_present"
        ):
            _copy(forgotten, batch_auctions=1)
        kept_version = fetch_all(forgotten, version, (kept,))
        assert len(kept_version) == 1
        assert fetch_all(forgotten, _DRAW, (broken,)) == []

    resumed = _copy(forgotten, batch_auctions=1)

    assert resumed.draws == 1
    assert len(fetch_all(forgotten, _DRAW, (broken,))) == 1
    assert fetch_all(forgotten, version, (kept,)) == kept_version


def test_재처리가_먼저_넣은_줄은_커밋을_기다렸다가_그대로_둔다(
    forgotten: PipelineServices, migrated_db: MigratedDatabase
) -> None:
    """같은 개정본을 다시 투영하는 트랜잭션과 겹치는 경우다. 두 줄이 되거나 실패하지 않아야 한다."""
    revision_id = _publish(forgotten)
    projected = fetch_all(forgotten, _DRAW, (revision_id,))
    _execute(
        forgotten,
        "delete from core.reserve_price_draw where auction_revision_id = %s",
        (revision_id,),
    )
    with (
        migrated_db.connect() as projector,
        ThreadPoolExecutor(max_workers=1) as executor,
    ):
        # 투영이 넣고 아직 커밋하지 않은 상태다.
        projector.execute(
            "insert into core.reserve_price_draw values (%s, %s, %s, %s, %s, %s, %s, %s)",
            projected[0],
        )
        running = executor.submit(_copy, forgotten)
        _wait_until_blocked_by(projector)
        assert not running.done()
        projector.commit()
        report = running.result(timeout=30)

    assert report.draws == 0
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == projected


def _wait_until_blocked_by(holder: psycopg.Connection) -> None:
    """다른 연결이 `holder`의 트랜잭션을 기다리기 시작할 때까지 본다. 정한 시간을 넘기면 시험을 실패시킨다."""
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        row = holder.execute(
            "select count(*) from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))"
        ).fetchone()
        if row is not None and row[0] == 1:
            return
        time.sleep(0.05)
    raise AssertionError("옮기기가 투영의 커밋을 기다리지 않았다")


def test_배열_길이가_어긋난_줄은_DB가_거절한다(
    pipeline_services: PipelineServices,
) -> None:
    revision_id = _publish(pipeline_services)

    with pytest.raises(
        psycopg.errors.CheckViolation, match="reserve_price_draw_candidates_aligned"
    ):
        _execute(
            pipeline_services,
            "update core.reserve_price_draw set candidate_sequences = array['1']"
            " where auction_revision_id = %s",
            (revision_id,),
        )


def test_남의_트랜잭션_위에서는_옮기기를_시작하지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    """블록이 savepoint가 되면 묶음마다 커밋한다는 보장이 거짓이 되므로 시작 전에 멈춘다(ADR 0059)."""
    connection = pipeline_services.connection
    with (
        connection.transaction(),
        pytest.raises(ProjectionTransactionScopeError, match="reserve price backfill"),
    ):
        backfill_reserve_price_draws(connection, mode="copy")
