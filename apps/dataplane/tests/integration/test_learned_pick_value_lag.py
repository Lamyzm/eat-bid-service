"""모듈 책임: 학습 맞춤 값 지연 기대가 지난 예약 회차의 입력을 놓친 경우에만 울리는지 실제 PostgreSQL로 고정한다.

통합 시험은 세션 DB 하나를 나눠 쓰고, 다른 시험들이 2027년의 고정 시각으로 발행·build를 남긴다. 그래서 기준 시각
`at`을 그보다 뒤인 2027-06-01 22:00 KST로 넣는다. 그 시각에 지난 회차는 그날 17:10 KST이고 이 파일이 만드는
발행·모형·스위치·값 build는 모두 그 전이다.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest

from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.monitoring.expectations import EXPECTATIONS

from .conftest import MigratedDatabase, PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import (
    _attempt,
    _build_values,
    _disable_all,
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


def _enable_at(services: PipelineServices, supplier_party_id: int) -> None:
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
    yield
    _disable_all(pipeline_services)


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


def test_회차_시각에_켜진_업체가_없으면_울리지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    clean_switch: None,
) -> None:
    _publish(pipeline_services)
    _import_model(pipeline_services, store)

    # 값 build가 최신 발행에 뒤처져 있어도 켜진 업체가 없으면 만들 값이 없다.
    assert _lag(pipeline_services) == []
