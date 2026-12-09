"""모듈 책임: 학습 맞춤 값 지연 기대가 지난 예약 회차의 입력을 놓친 경우에만 울리는지 실제 PostgreSQL로 고정한다.

통합 시험은 세션 DB 하나를 나눠 쓰고, 다른 시험들이 2027년의 고정 시각으로 발행·build를 남긴다. 그래서 기준 시각
`at`을 그보다 뒤인 2027-06-01 22:00 KST로 넣는다. 그 시각에 지난 회차는 그날 17:10 KST이고 이 파일이 만드는
발행·모형·스위치·값 build는 모두 그 전이다.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.monitoring.expectations import EXPECTATIONS

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import (
    _attempt,
    _build_values,
    _enable,
    _end_all_passes,
    _import_model,
    _publish,
)

# 2027-06-01 22:00 KST. 회차 여유 2시간을 빼면 20:00이라 그날 17:10 회차가 "가장 최근에 지난 회차"다.
AT = datetime(2027, 6, 1, 13, 0, tzinfo=UTC)
# 이 파일의 발행(2027-01-01 근처)보다 뒤, 모형·값 build 시각(2027-03-01부터)보다 앞이다.
ENABLED_AT = datetime(2027, 2, 15, tzinfo=UTC)


def _lag(services: PipelineServices) -> list[tuple[Any, ...]]:
    expectation = next(item for item in EXPECTATIONS if item.key == "learned-pick-value-lag")
    return fetch_all(services, expectation.sql, {**expectation.parameters, "at": AT})


def _disable_all(services: PipelineServices) -> None:
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update app.learned_pick_enablement
               set disabled_at = greatest(enabled_at, now()),
                   disabled_by_principal_id = enabled_by_principal_id
             where disabled_at is null
            """
        )


def _enable_at(services: PipelineServices, supplier_party_id: int) -> None:
    """이 기대는 아직 옛 스위치 표로 회차 시각의 대상을 판정한다. 값 build의 대상은 이용권 view이므로 둘을 함께 세운다."""
    _enable(services, supplier_party_id)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute("insert into app.principal default values returning principal_id")
        principal = cursor.fetchone()
        cursor.execute(
            "insert into app.workspace (name) values ('값 지연 시험') returning workspace_id"
        )
        workspace = cursor.fetchone()
        assert principal is not None and workspace is not None
        cursor.execute(
            """
            insert into app.learned_pick_enablement
              (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
            values (%s, %s, %s, %s)
            """,
            (workspace[0], supplier_party_id, ENABLED_AT, principal[0]),
        )


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def clean_switch(pipeline_services: PipelineServices) -> Iterator[None]:
    _disable_all(pipeline_services)
    _end_all_passes(pipeline_services)
    yield
    _disable_all(pipeline_services)
    _end_all_passes(pipeline_services)


def test_켜진_업체가_있는데_회차가_새_발행을_반영하지_않았으면_울리고_반영하면_멈춘다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_switch: None,
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable_at(pipeline_services, party_id)

    # 회차 전에 발행·모형·켜진 업체가 다 있었는데 그 입력의 값 build가 없다.
    assert len(_lag(pipeline_services)) == 1

    _build_values(pipeline_services, store)
    assert _lag(pipeline_services) == []

    # 회차 전에 새 발행이 하나 더 들어왔는데 값 build는 앞 발행에 머물러 있다.
    _publish(pipeline_services)
    ((missed_slot, expected_publication, *_),) = _lag(pipeline_services)
    assert missed_slot == datetime(2027, 6, 1, 8, 10, tzinfo=UTC)
    ((latest,),) = fetch_all(
        pipeline_services,
        """
        select publication_id::text from ingest.publication
         where status = 'published' order by activated_at desc, publication_id desc limit 1
        """,
    )
    assert expected_publication == latest

    _build_values(pipeline_services, store)
    assert _lag(pipeline_services) == []


def _replay로_돌린다(services: PipelineServices, publication_id: str, activated_at: datetime) -> None:
    """발행 하나를 replay 발행으로 바꾼다. replay는 시작 시각을 발행 시각으로 남긴다(#391) — 그 모양을 시각으로 흉내 낸다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update ingest.run r
               set mode = 'replay'
              from ingest.publication p
             where p.run_id = r.run_id and p.publication_id = %s
            """,
            (publication_id,),
        )
        cursor.execute(
            "update ingest.publication set validated_at = %s, activated_at = %s where publication_id = %s",
            (activated_at, activated_at, publication_id),
        )


def test_회차_직전_시각이_찍힌_replay_발행은_기대하지_않고_실행_상한보다_앞선_replay는_기대한다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_switch: None,
) -> None:
    """2026-12-09 거짓 경보: 11:25로 찍힌 replay는 12:43에야 커밋돼 12:10 값 회차가 볼 수 없었다(#388)."""
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable_at(pipeline_services, party_id)
    _build_values(pipeline_services, store)
    assert _lag(pipeline_services) == []

    _publish(pipeline_services)
    ((replay_id,),) = fetch_all(
        pipeline_services,
        """
        select publication_id::text from ingest.publication
         where status = 'published' order by activated_at desc, publication_id desc limit 1
        """,
    )
    slot = datetime(2027, 6, 1, 8, 10, tzinfo=UTC)

    _replay로_돌린다(pipeline_services, replay_id, slot - timedelta(minutes=45))
    assert _lag(pipeline_services) == []

    _replay로_돌린다(pipeline_services, replay_id, slot - timedelta(hours=9))
    ((_, expected_publication, *_),) = _lag(pipeline_services)
    assert expected_publication == replay_id


def test_회차_시각에_켜진_업체가_없으면_울리지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_switch: None,
) -> None:
    _publish(pipeline_services)
    _import_model(pipeline_services, store)

    # 값 build가 최신 발행에 뒤처져 있어도 켜진 업체가 없으면 만들 값이 없다.
    assert _lag(pipeline_services) == []
