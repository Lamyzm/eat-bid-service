"""추첨 후보가 개정본당 한 줄로 앉고, 그 표가 생기기 전 개정본은 옮기기가 투영과 같은 줄을 만드는지 실제 PostgreSQL에서
확인한다(#1293, ADR 0134)."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import LiteralString

import psycopg
import pytest

from eatbid.core.repository import (
    ProjectionContractError,
    ProjectionTransactionScopeError,
)
from eatbid.core.reserve_price_backfill import (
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


def _publish_with_publication(services: PipelineServices, fixture: Path):
    publication_id, _ = publish_v2_observation(services, fixture.read_bytes())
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


def _execute(services: PipelineServices, sql: LiteralString, parameters: tuple = ()) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(sql, parameters)


@pytest.fixture
def forgotten(pipeline_services: PipelineServices) -> Iterator[PipelineServices]:
    """표가 생기기 전에 공개한 DB를 흉내 낸다. 시험 DB는 세션이 함께 쓰므로 끝나면 다른 시험의 줄까지 다시 채운다."""
    yield pipeline_services
    backfill_reserve_price_draws(pipeline_services.connection)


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

    backfill_reserve_price_draws(forgotten.connection)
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
    ((total,),) = fetch_all(forgotten, "select count(*) from core.reserve_price_draw")
    _execute(forgotten, "delete from core.reserve_price_draw")
    progress: list[ReservePriceBackfillProgress] = []

    first = backfill_reserve_price_draws(
        forgotten.connection, batch_revisions=1, on_progress=progress.append
    )

    assert len(projected) == 1
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == projected
    assert fetch_all(forgotten, _DRAW, (without_draw,)) == []
    assert first.draws_inserted == total
    assert first.revisions_without_draw >= 1
    assert progress[-1].draws_inserted == total
    assert progress[-1].last_revision_id == progress[-1].max_revision_id
    assert len(progress) == first.batches
    assert (
        forgotten.connection.info.transaction_status
        is psycopg.pq.TransactionStatus.IDLE
    )
    # 다른 연결에서도 보여야 묶음마다 커밋한 것이다.
    with migrated_db.connect() as other, other.cursor() as cursor:
        cursor.execute("select count(*) from core.reserve_price_draw")
        assert cursor.fetchone() == (total,)

    second = backfill_reserve_price_draws(forgotten.connection)

    assert second.draws_inserted == 0
    assert second.revisions_without_draw == first.revisions_without_draw
    assert fetch_all(forgotten, _DRAW, (revision_id,)) == projected


def test_옮기기는_이미_있는_줄을_고치지_않는다(forgotten: PipelineServices) -> None:
    revision_id = _publish(forgotten)
    version = "select xmin::text from core.reserve_price_draw where auction_revision_id = %s"
    before = fetch_all(forgotten, version, (revision_id,))

    backfill_reserve_price_draws(forgotten.connection)

    assert fetch_all(forgotten, version, (revision_id,)) == before


def test_모르는_뽑힘_표시가_있으면_그_묶음에서_멈추고_앞_묶음은_남는다(
    forgotten: PipelineServices,
) -> None:
    """모르는 값을 뽑히지 않음으로 메우지 않는다. 다시 돌리면 멈춘 자리부터 이어 간다."""
    kept = _publish(forgotten)
    broken = _publish(forgotten)
    _execute(forgotten, "delete from core.reserve_price_draw")
    replace_flag = """
        update ingest.normalized_record record
           set normalized_payload = jsonb_set(
             normalized_payload, '{reservePriceDraw,candidates,0,chosen,code}', to_jsonb(%s::text))
          from core.auction_revision revision
         where revision.normalized_record_id = record.normalized_record_id
           and revision.auction_revision_id = %s
    """
    ((original,),) = fetch_all(
        forgotten,
        """
        select record.normalized_payload #>> '{reservePriceDraw,candidates,0,chosen,code}'
          from ingest.normalized_record record join core.auction_revision revision
         using (normalized_record_id) where revision.auction_revision_id = %s
        """,
        (broken,),
    )
    _execute(forgotten, replace_flag, ("Z", broken))
    try:
        with pytest.raises(
            psycopg.errors.CheckViolation, match="reserve_price_draw_candidates_present"
        ):
            backfill_reserve_price_draws(forgotten.connection, batch_revisions=1)
        assert len(fetch_all(forgotten, _DRAW, (kept,))) == 1
        assert fetch_all(forgotten, _DRAW, (broken,)) == []
    finally:
        _execute(forgotten, replace_flag, (original, broken))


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
        backfill_reserve_price_draws(connection)
