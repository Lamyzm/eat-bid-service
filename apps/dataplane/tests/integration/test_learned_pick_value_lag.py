"""모듈 책임: 학습 맞춤 값 지연 기대가 지난 예약 회차의 입력을 놓친 경우에만 울리는지 실제 PostgreSQL로 고정한다.

기준 시각 `at`은 2027-06-01 22:00 KST다. 그 시각에 지난 회차는 그날 17:10 KST이고 이 파일이 만드는
발행·모형·이용권·값 build는 모두 그 전이다. 발행 하나를 그 회차 직전 시각으로 옮겨 최신 발행으로 남기므로 다른 파일과
DB를 나눠 쓰지 않는다.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.monitoring.expectations import EXPECTATIONS

from . import conftest
from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import (
    ROSTER_AREA,
    _attempt,
    _build_values,
    _enable,
    _end_all_passes,
    _grant,
    _import_model,
    _new_party,
    _publish,
    _seat,
)

# 2027-06-01 22:00 KST. 회차 여유 2시간을 빼면 20:00이라 그날 17:10 회차가 "가장 최근에 지난 회차"다.
AT = datetime(2027, 6, 1, 13, 0, tzinfo=UTC)

migrated_db = conftest.fresh_db


def _lag(services: PipelineServices) -> list[tuple[Any, ...]]:
    expectation = next(
        item for item in EXPECTATIONS if item.key == "learned-pick-value-lag"
    )
    return fetch_all(services, expectation.sql, {**expectation.parameters, "at": AT})


def _enable_at(services: PipelineServices, supplier_party_id: int) -> int:
    """이용권만 준다. 옛 업체별 스위치 줄은 만들지 않는다 — 감시는 값 계산 대상 view만 읽는다(#628)."""
    return _enable(services, supplier_party_id)


def _became_target_at(
    services: PipelineServices, workspace_id: int, at: datetime
) -> None:
    """그 계정의 사업장을 그 시각에 등록한 것으로 옮긴다. view의 `target_since`가 그 시각 뒤가 된다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "update app.registered_business set registered_at = %s where workspace_id = %s",
            (at, workspace_id),
        )


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def clean_passes(pipeline_services: PipelineServices) -> Iterator[None]:
    _end_all_passes(pipeline_services)
    yield
    _end_all_passes(pipeline_services)


def test_켜진_업체가_있는데_회차가_새_발행을_반영하지_않았으면_울리고_반영하면_멈춘다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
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


def _replay로_돌린다(
    services: PipelineServices, publication_id: str, activated_at: datetime
) -> None:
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
    clean_passes: None,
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


def test_스위치_없이_이용권만_받은_업체가_값_build에_빠졌으면_울리고_회차_뒤에_생긴_대상은_다음_회차의_몫이다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable_at(pipeline_services, party_id)
    _build_values(pipeline_services, store)
    assert _lag(pipeline_services) == []

    # 같은 발행·같은 모형인데 회차 전에 이용권을 받은 업체가 하나 더 생겼고(스위치 줄 없음), 활성 build는 그 업체를 받지 않았다.
    _new_party(pipeline_services, "6000000628")
    workspace_id = _grant(pipeline_services, "6000000628")
    assert len(_lag(pipeline_services)) == 1

    # 그 대상이 회차(17:10 KST) 뒤에 생겼다면 아직 놓친 것이 아니다.
    _became_target_at(
        pipeline_services, workspace_id, datetime(2027, 6, 1, 9, 0, tzinfo=UTC)
    )
    assert _lag(pipeline_services) == []

    _became_target_at(
        pipeline_services, workspace_id, datetime(2027, 6, 1, 7, 0, tzinfo=UTC)
    )
    assert len(_lag(pipeline_services)) == 1
    _build_values(pipeline_services, store)
    assert _lag(pipeline_services) == []


def test_자리가_없는_계정과_회차_뒤에_자리를_받은_계정의_업체는_빠졌다고_보지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable_at(pipeline_services, party_id)
    _build_values(pipeline_services, store)
    _new_party(pipeline_services, "6000001594")
    workspace_id = _grant(pipeline_services, "6000001594", areas=())
    assert _lag(pipeline_services) == []

    _seat(
        pipeline_services,
        workspace_id,
        ROSTER_AREA,
        added_at=datetime(2027, 6, 1, 9, 0, tzinfo=UTC),
    )
    assert _lag(pipeline_services) == []
    # 회차(17:10 KST) 전부터 자리가 있었는데 활성 build가 그 업체를 받지 않았다.
    _seat(
        pipeline_services,
        workspace_id,
        ROSTER_AREA,
        item="수산물",
        added_at=datetime(2027, 6, 1, 7, 0, tzinfo=UTC),
    )
    assert len(_lag(pipeline_services)) == 1


def test_회차_시각에_켜진_업체가_없으면_울리지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_passes: None,
) -> None:
    _publish(pipeline_services)
    _import_model(pipeline_services, store)

    # 값 build가 최신 발행에 뒤처져 있어도 켜진 업체가 없으면 만들 값이 없다.
    assert _lag(pipeline_services) == []
