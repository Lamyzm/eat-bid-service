"""학습 맞춤(K2) 모형·값 build가 실제 PostgreSQL에서 읽기·멱등·활성화·회수를 지키는지 확인한다(#255, ADR 0076).

값 계산 자체(특징·곡선·고르기)는 단위 시험이 연구 정답과 견준다. 여기서는 그 계산이 core에서 무엇을 읽고, 결과를 어떤
build 수명주기로 공개하는지를 본다. 기억 70건을 채우는 시장을 DB에 세우는 대신 계산 단계만 바꿔 끼워 행 쓰기를 확인한다.

세션이 DB 하나를 공유하므로 이 파일의 build 시각은 단조 시계 하나에서 꺼낸다 — 같은 mart의 활성 build를 물리는 시각이
물려지는 build의 활성 시각보다 앞서면 `mart_build_supersession_chronology`가 막는다.
"""

from __future__ import annotations

import itertools
from collections.abc import Iterator, Sequence
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

import pytest

from eatbid.learned_pick import values_job
from eatbid.learned_pick.market import month_index_of
from eatbid.learned_pick.model import weights_sha256
from eatbid.learned_pick.model_import import frozen_model, import_learned_pick_model
from eatbid.learned_pick.reader import (
    LearnedPickReadScopeError,
    read_value_inputs,
    read_value_targets,
)
from eatbid.learned_pick.store import (
    LearnedPickValueFirmRow,
    LearnedPickValueRow,
    PsycopgLearnedPickStore,
)
from eatbid.learned_pick.values_job import ComputedValues, build_learned_pick_values
from eatbid.mart.reaper import reap_expired_builds
from eatbid.source.eat.code_schemes import AUCTION_ITEM_SCHEME, ELIGIBILITY_AREA

from .conftest import MigratedDatabase, PipelineServices
from .mart_seed import code_value
from .mart_support import fetch_all
from .test_history_marts_schedule import _publish_latest

BUILD_SHA = "f" * 40
# 계산 단계를 바꿔 끼운 시험이 쓰는 값 목록이다. 첫 값은 그 시험들의 배수 9921과 같아야 DB가 받는다.
FAKE_TICKETS = (9921, *range(10001, 10020))
# 이 파일의 publication 활성 순서. 과거 기록 mart 시험(0~)보다 뒤라 이 파일의 발행이 최신 발행이 된다.
_publication_order = itertools.count(100)
_ticks = itertools.count()
CLOCK_START = datetime(2027, 3, 1, tzinfo=UTC)
# 원본 고정 파일(bid-detail-roster.xml)의 공고: 2025-11-20 10:00 KST 마감, 11:20 KST 개찰, 하한 90%.
ROSTER_MONTH = month_index_of("2025-11")
BEFORE_ROSTER_DEADLINE = datetime(2025, 11, 20, 0, 0, tzinfo=UTC)
AFTER_ROSTER_DEADLINE = datetime(2025, 11, 20, 2, 0, tzinfo=UTC)
# 그 공고의 참가제한지역이다. 이용권을 주는 시험 계정은 따로 정하지 않으면 이 지역의 자리에 든다.
ROSTER_AREA = "15714"


def _tick() -> datetime:
    return CLOCK_START + timedelta(minutes=next(_ticks))


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def no_target(pipeline_services: PipelineServices) -> Iterator[None]:
    """다른 시험이 준 이용권을 모두 끝내고 시작하고, 이 시험이 준 것도 끝내고 끝낸다."""
    _end_all_passes(pipeline_services)
    yield
    _end_all_passes(pipeline_services)


def _end_all_passes(services: PipelineServices) -> None:
    # 해지처럼 끝을 지금으로 자른다. view는 질의 시각으로 판정하므로 다음 읽기부터 빠진다.
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update app.account_pass
               set ends_at = greatest(starts_at, now())
             where canceled_at is null and ends_at > now()
            """
        )


def _business_number_of(services: PipelineServices, supplier_party_id: int) -> str:
    """업체의 사업자번호 열 자리다. 원본 고정 파일의 업체에 번호 관측이 없으면 합성 번호를 붙인다."""
    found = fetch_all(
        services,
        """
        select v.code from core.supplier_party s
          join core.code_value v on v.code_value_id = s.business_number_code_value_id
         where s.supplier_party_id = %s
        """,
        (supplier_party_id,),
    )
    if found:
        return str(found[0][0]).replace("-", "")
    number = f"7{supplier_party_id:09d}"[-10:]
    code_value_id = code_value(services, namespace="eat:business-number", code=number)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "update core.supplier_party set business_number_code_value_id = %s where supplier_party_id = %s",
            (code_value_id, supplier_party_id),
        )
    return number


def _seat(
    services: PipelineServices,
    workspace_id: int,
    area_code: str,
    *,
    item: str = "쇠고기",
    added_at: datetime | None = None,
) -> None:
    """이용권이 있는 계정을 지역과 품목 자리 하나에 넣는다."""
    region = code_value(services, namespace=ELIGIBILITY_AREA.namespace, code=area_code)
    item_id = code_value(services, namespace=AUCTION_ITEM_SCHEME, code=item)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            insert into app.account_seat
              (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
            select workspace_id, %s, %s, coalesce(%s, now()), created_by_principal_id
              from app.account_pass where workspace_id = %s limit 1
            """,
            (region, item_id, added_at, workspace_id),
        )
        assert cursor.rowcount == 1


def _leave_seats(services: PipelineServices, workspace_id: int) -> None:
    """계정을 든 자리 모두에서 뺀다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            update app.account_seat
               set removed_at = greatest(added_at, now()), removed_by_principal_id = added_by_principal_id
             where workspace_id = %s and removed_at is null
            """,
            (workspace_id,),
        )


def _grant(
    services: PipelineServices,
    business_number: str,
    *,
    areas: Sequence[str] = (ROSTER_AREA,),
) -> int:
    """새 계정 하나에 오늘 걸친 이용권과 `areas`의 자리를 주고 그 사업자번호를 등록한다. 계정 번호를 돌려준다."""
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            "insert into app.principal default values returning principal_id"
        )
        principal = cursor.fetchone()
        cursor.execute(
            "insert into app.workspace (name) values ('학습 맞춤 시험') returning workspace_id"
        )
        workspace = cursor.fetchone()
        assert principal is not None and workspace is not None
        (principal_id,), (workspace_id,) = principal, workspace
        cursor.execute(
            """
            insert into app.account_pass
              (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
            values (%s, now() - interval '1 day', now() + interval '30 days', 'pilot', %s, now())
            """,
            (workspace_id, principal_id),
        )
        cursor.execute(
            """
            insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
            values (%s, %s, %s)
            """,
            (workspace_id, business_number, principal_id),
        )
    assert isinstance(workspace_id, int)
    for area in areas:
        _seat(services, workspace_id, area)
    return workspace_id


def _new_party(services: PipelineServices, business_number: str) -> int:
    """그 사업자번호로 처음 관측된 합성 업체를 세운다."""
    code_value_id = code_value(
        services, namespace="eat:business-number", code=business_number
    )
    ((party,),) = fetch_all(
        services,
        """
        insert into core.supplier_party (type, canonical_name, business_number_code_value_id)
        values ('company', '합성 업체', %s) returning supplier_party_id
        """,
        (code_value_id,),
    )
    return int(party)


def _enable(
    services: PipelineServices,
    supplier_party_id: int,
    *,
    areas: Sequence[str] = (ROSTER_AREA,),
) -> int:
    return _grant(
        services, _business_number_of(services, supplier_party_id), areas=areas
    )


def _firm_outcomes(services: PipelineServices, build_id: int) -> list[tuple[int, str]]:
    return [
        (int(party), str(outcome))
        for party, outcome in fetch_all(
            services,
            """
            select supplier_party_id, outcome from mart.learned_pick_value_firm
             where build_id = %s order by supplier_party_id
            """,
            (build_id,),
        )
    ]


def _publish(services: PipelineServices) -> str:
    """원본 고정 파일을 새 공고 번호로 발행·투영하고 그 공고 번호를 돌려준다."""
    _, publication_id = _publish_latest(services, order=next(_publication_order))
    ((external_bid_id,),) = fetch_all(
        services,
        """
        select distinct a.external_bid_id
          from ingest.publication_record pr
          join core.auction_revision r using (normalized_record_id)
          join core.auction_attempt a using (auction_attempt_id)
         where pr.publication_id = %s
        """,
        (publication_id,),
    )
    return str(external_bid_id)


def _attempt(services: PipelineServices, external_bid_id: str) -> tuple[int, int, int]:
    """(공고 시도, 최신 개정본, 투찰한 업체 하나)."""
    ((attempt_id, revision_id, party_id),) = fetch_all(
        services,
        """
        select a.auction_attempt_id, r.auction_revision_id, min(b.supplier_party_id)
          from core.auction_attempt a
          join core.auction_revision r using (auction_attempt_id)
          join core.bid_submission b using (auction_revision_id)
         where a.external_bid_id = %s
         group by a.auction_attempt_id, r.auction_revision_id
        """,
        (external_bid_id,),
    )
    return int(attempt_id), int(revision_id), int(party_id)


def _import_model(services: PipelineServices, store: PsycopgLearnedPickStore) -> int:
    built_at = _tick()
    result = import_learned_pick_model(
        services.connection,
        store,
        frozen_model("2026-12"),
        as_of=built_at,
        built_at=built_at,
        build_sha=BUILD_SHA,
    )
    assert result.build_id is not None
    return result.build_id


def _build_values(services: PipelineServices, store: PsycopgLearnedPickStore) -> Any:
    built_at = _tick()
    return build_learned_pick_values(
        services.connection,
        store,
        as_of=built_at,
        built_at=built_at,
        build_sha=BUILD_SHA,
    )


def _build_row(services: PipelineServices, build_id: int) -> tuple[Any, ...]:
    ((row),) = fetch_all(
        services,
        """
        select mart_name, status, row_count, retain_until, region_scheme, calc_version
          from mart.build where build_id = %s
        """,
        (build_id,),
    )
    return tuple(row)


def test_동결_모형을_올리면_모형_한_줄이_물리고_같은_발행에서_다시_올려도_같은_build를_쓴다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> None:
    _publish(pipeline_services)
    frozen = frozen_model("2026-12")
    first_at = _tick()
    first = import_learned_pick_model(
        pipeline_services.connection,
        store,
        frozen,
        as_of=first_at,
        built_at=first_at,
        build_sha=BUILD_SHA,
    )
    again_at = _tick()
    again = import_learned_pick_model(
        pipeline_services.connection,
        store,
        frozen,
        as_of=again_at,
        built_at=again_at,
        build_sha=BUILD_SHA,
    )

    assert (first.status, first.reused) == ("active", False)
    assert (again.build_id, again.reused) == (first.build_id, True)
    assert first.build_id is not None
    mart_name, status, row_count, retain_until, region_scheme, _ = _build_row(
        pipeline_services, first.build_id
    )
    # 모형은 회수 대상이 아니다 — 값 build가 이 build 번호를 가리키는 동안 지워지면 계보가 끊긴다.
    assert (mart_name, status, row_count, retain_until, region_scheme) == (
        "learned_pick_model",
        "active",
        1,
        None,
        None,
    )
    ((weights, sha, award_month),) = fetch_all(
        pipeline_services,
        "select weights, model_sha256, award_month_kst from mart.learned_pick_model where build_id = %s",
        (first.build_id,),
    )
    assert bytes(weights) == frozen.weights
    assert sha == weights_sha256(frozen.weights) == frozen.meta["weights_sha256"]
    assert award_month.isoformat() == "2026-12-01"
    assert pipeline_services.connection.info.transaction_status.name == "IDLE"


def test_계산_대상_업체가_없으면_값_build를_만들지_않고_성공한다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, no_target: None
) -> None:
    _publish(pipeline_services)
    _import_model(pipeline_services, store)
    ((before,),) = fetch_all(
        pipeline_services,
        "select count(*) from mart.build where mart_name = 'learned_pick_value'",
    )

    result = _build_values(pipeline_services, store)

    assert (result.status, result.reason, result.build_id) == (
        "skipped",
        "no-target-firm",
        None,
    )
    ((after,),) = fetch_all(
        pipeline_services,
        "select count(*) from mart.build where mart_name = 'learned_pick_value'",
    )
    assert after == before


def test_기억이_70건에_못_미치는_업체는_값_없이_빈_build를_물리고_같은_입력이면_다시_만들지_않는다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, no_target: None
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    model_build_id = _import_model(pipeline_services, store)
    _enable(pipeline_services, party_id)

    first = _build_values(pipeline_services, store)
    again = _build_values(pipeline_services, store)

    assert (first.status, first.reason, first.row_count) == ("active", None, 0)
    assert first.model_build_id == model_build_id
    assert first.firms_below_memory_minimum == (party_id,)
    assert (again.status, again.reason, again.build_id) == (
        "active",
        "already-active",
        first.build_id,
    )
    assert first.build_id is not None
    assert _build_row(pipeline_services, first.build_id)[:3] == (
        "learned_pick_value",
        "active",
        0,
    )
    # 건너뛴 업체가 결과 파일만이 아니라 build 기록에 남는다 — 운영 화면의 `계산식 값 · 투찰 기록 적음`이 이것을 읽는다.
    assert _firm_outcomes(pipeline_services, first.build_id) == [
        (party_id, "below-memory-minimum")
    ]


def test_값_행을_쓰고_대상이_바뀌었다_돌아와도_새_build가_앞_build를_물리고_하루_뒤_회수된다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    no_target: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempt_id, revision_id, party_id = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _import_model(pipeline_services, store)

    def computed(
        *_: Any, firms: tuple[int, ...], model_build_id: int, build_id: int, **__: Any
    ) -> ComputedValues:
        rows = tuple(
            LearnedPickValueRow(
                supplier_party_id=firm,
                auction_attempt_id=attempt_id,
                auction_revision_id=revision_id,
                multiple_ten_thousandths=9921,
                expected_position_wins=Decimal("0.123457"),
                memory_round_count=276,
                model_build_id=model_build_id,
                ticket_multiples=FAKE_TICKETS,
                computed_in_build_id=build_id,
            )
            for firm in firms
        )
        return ComputedValues(
            rows=rows,
            firms_below_memory_minimum=(),
            firm_outcomes=tuple(
                LearnedPickValueFirmRow(supplier_party_id=firm, outcome="computed")
                for firm in firms
            ),
            carried_count=0,
            target_count=1,
            narrow_margin_count=0,
            smallest_margin=0.01,
        )

    monkeypatch.setattr(values_job, "compute_values", computed)
    _enable(pipeline_services, party_id)
    first = _build_values(pipeline_services, store)
    assert first.build_id is not None and first.row_count == 1
    stored = fetch_all(
        pipeline_services,
        """
        select supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths,
               expected_position_wins, memory_round_count, model_build_id, ticket_multiples
          from mart.learned_pick_value where build_id = %s
        """,
        (first.build_id,),
    )
    assert stored == [
        (
            party_id,
            attempt_id,
            revision_id,
            9921,
            Decimal("0.123457"),
            276,
            first.model_build_id,
            list(FAKE_TICKETS),
        )
    ]

    assert _firm_outcomes(pipeline_services, first.build_id) == [(party_id, "computed")]

    # 같은 발행에서 대상이 A → B → A로 돌아온다. 돌아온 A가 처음 A build의 키와 같았다면 이미 물린 build를 되살릴 수 없어
    # 다음 발행까지 회차마다 멈췄다. 키에 직전 활성 build가 실려 새 build가 된다.
    other_workspace = _grant(pipeline_services, "6000000025")
    _new_party(pipeline_services, "6000000025")
    second = _build_values(pipeline_services, store)
    assert second.build_id not in {None, first.build_id}
    assert second.enabled_firms == 2
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update app.account_pass set ends_at = greatest(starts_at, now()) where workspace_id = %s",
            (other_workspace,),
        )
    third = _build_values(pipeline_services, store)

    assert third.build_id not in {None, first.build_id, second.build_id}
    _, status, _, retain_until, _, _ = _build_row(pipeline_services, first.build_id)
    assert status == "superseded" and retain_until is not None
    assert third.build_id is not None
    assert _build_row(pipeline_services, third.build_id)[1] == "active"
    assert _firm_outcomes(pipeline_services, third.build_id) == [(party_id, "computed")]

    report = reap_expired_builds(
        pipeline_services.connection, as_of=retain_until + timedelta(minutes=1)
    )

    reaped = {item.build_id: item for item in report.reaped}
    assert reaped[first.build_id].mart_name == "learned_pick_value"
    assert reaped[first.build_id].rows_deleted == 1
    ((left,),) = fetch_all(
        pipeline_services,
        "select count(*) from mart.learned_pick_value where build_id = %s",
        (first.build_id,),
    )
    assert left == 0


def test_값_계산이_실패하면_build를_failed로_남기고_다음_회차가_같은_키로_새로_만든다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    no_target: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable(pipeline_services, party_id)

    def broken(*_: Any, **__: Any) -> ComputedValues:
        raise RuntimeError("계산 중 멈춤")

    with monkeypatch.context() as patch:
        patch.setattr(values_job, "compute_values", broken)
        with pytest.raises(RuntimeError, match="계산 중 멈춤"):
            _build_values(pipeline_services, store)
    ((failed_id, failed_calc),) = fetch_all(
        pipeline_services,
        """
        select build_id, calc_version from mart.build
         where mart_name = 'learned_pick_value' and status = 'failed'
         order by build_id desc limit 1
        """,
    )

    retried = _build_values(pipeline_services, store)

    assert retried.status == "active" and retried.build_id is not None
    assert _build_row(pipeline_services, retried.build_id)[5] == failed_calc
    assert (
        fetch_all(
            pipeline_services,
            "select 1 from mart.build where build_id = %s",
            (failed_id,),
        )
        == []
    )


def test_계산_대상은_활성_모형과_이용권_계정의_학습_업체를_업체마다_한_번_읽는다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, no_target: None
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    model_build_id = _import_model(pipeline_services, store)
    # 같은 사업자번호를 두 계정이 등록해도 막지 않는다(ADR 0089 결정 3, #473). 두 계정 모두 대상이고 값은 업체마다 한 벌이다.
    _enable(pipeline_services, party_id)
    _enable(pipeline_services, party_id)

    targets = read_value_targets(pipeline_services.connection)

    assert targets.model is not None and targets.model.build_id == model_build_id
    assert targets.model.award_month_index == month_index_of("2026-12")
    assert targets.model.weights == frozen_model("2026-12").weights
    assert targets.target_firms == (party_id,)


def test_등록_뒤_처음_관측된_업체는_다음_build에_들고_끝난_계정의_업체는_빠진다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, no_target: None
) -> None:
    _, _, party_id = _attempt(pipeline_services, _publish(pipeline_services))
    _import_model(pipeline_services, store)
    _enable(pipeline_services, party_id)
    # 아직 eaT 명단에 나온 적 없는 업체를 등록한다. 등록 때 표에 적어 두는 방식이면 이 업체는 영영 빠진다.
    late_number = "6000000017"
    late_workspace = _grant(pipeline_services, late_number)

    before = _build_values(pipeline_services, store)
    assert before.status == "active" and before.build_id is not None
    assert _firm_outcomes(pipeline_services, before.build_id) == [
        (party_id, "below-memory-minimum")
    ]

    late_party = _new_party(pipeline_services, late_number)
    observed = _build_values(pipeline_services, store)
    assert observed.build_id not in {None, before.build_id}
    assert observed.build_id is not None
    assert {
        firm for firm, _ in _firm_outcomes(pipeline_services, observed.build_id)
    } == {
        party_id,
        late_party,
    }

    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update app.account_pass set ends_at = greatest(starts_at, now()) where workspace_id = %s",
            (late_workspace,),
        )
    ended = _build_values(pipeline_services, store)
    assert ended.build_id not in {None, observed.build_id}
    assert ended.build_id is not None
    assert [firm for firm, _ in _firm_outcomes(pipeline_services, ended.build_id)] == [
        party_id
    ]


def _floor_relative(
    bid_rate: Decimal, floor: Decimal, planned: Decimal, base: Decimal
) -> float:
    exact = (bid_rate / floor) * (planned / base)
    return float(exact.quantize(Decimal("0.00000001"), rounding=ROUND_HALF_UP))


def test_지난_시장은_하한_90_공고와_투찰_배수를_core에서_연구와_같은_식으로_읽는다(
    pipeline_services: PipelineServices, no_target: None
) -> None:
    attempt_id, revision_id, party_id = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _enable(pipeline_services, party_id)

    inputs = read_value_inputs(
        pipeline_services.connection,
        as_of=AFTER_ROSTER_DEADLINE,
        award_month_index=ROSTER_MONTH + 1,
        window_months=1,
    )

    rounds = {auction.attempt_id: auction for auction in inputs.past.rounds}
    auction = rounds[attempt_id]
    assert (auction.revision_id, auction.month_index, auction.floor_rate_percent) == (
        revision_id,
        ROSTER_MONTH,
        90,
    )
    assert (auction.deadline_kst, auction.opened_kst) == (
        "2025-11-20T10:00",
        "2025-11-20T11:20",
    )
    expected = fetch_all(
        pipeline_services,
        """
        select b.supplier_party_id, b.bid_rate, r.floor_rate, r.planned_amount, r.base_amount
          from core.bid_submission b
          join core.auction_revision r using (auction_revision_id)
         where b.auction_revision_id = %s
        """,
        (revision_id,),
    )
    bids = inputs.past.bids
    mine = bids.attempt_id == attempt_id
    assert sorted(
        zip(
            bids.supplier_party_id[mine].tolist(),
            bids.floor_relative[mine].tolist(),
            strict=True,
        )
    ) == sorted(
        (int(party), _floor_relative(rate, floor, planned, base))
        for party, rate, floor, planned, base in expected
    )
    assert len(expected) == 7
    # 마감이 지난 공고는 대상이 아니다.
    assert attempt_id not in {target.auction.attempt_id for target in inputs.targets}


def test_대상_공고는_마감_전인_하한_90_공고이고_앞_달_모형으로도_같은_공고를_읽는다(
    pipeline_services: PipelineServices, no_target: None
) -> None:
    attempt_id, revision_id, party_id = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _enable(pipeline_services, party_id)

    before = read_value_inputs(
        pipeline_services.connection,
        as_of=BEFORE_ROSTER_DEADLINE,
        award_month_index=ROSTER_MONTH,
        window_months=1,
    )
    earlier_model = read_value_inputs(
        pipeline_services.connection,
        as_of=BEFORE_ROSTER_DEADLINE,
        award_month_index=ROSTER_MONTH - 1,
        window_months=1,
    )

    targets = {target.auction.attempt_id: target for target in before.targets}
    assert targets[attempt_id].auction.revision_id == revision_id
    assert targets[attempt_id].auction.announced_kst is not None
    assert targets[attempt_id].firms == {party_id}
    assert earlier_model.targets == before.targets


def test_개찰_시각이_빈_대상_공고는_건너뛰고_읽기를_멈추지_않는다(
    pipeline_services: PipelineServices, no_target: None
) -> None:
    attempt_id, revision_id, party_id = _attempt(
        pipeline_services, _publish(pipeline_services)
    )
    _enable(pipeline_services, party_id)
    with (
        pipeline_services.connection.transaction(),
        pipeline_services.connection.cursor() as cursor,
    ):
        cursor.execute(
            "update core.auction_revision set opened_at = null where auction_revision_id = %s",
            (revision_id,),
        )

    inputs = read_value_inputs(
        pipeline_services.connection,
        as_of=BEFORE_ROSTER_DEADLINE,
        award_month_index=ROSTER_MONTH,
        window_months=1,
    )

    # 개찰 시각이 비어 있으면 계산하지 않는다. 이 공고 하나 때문에 회차 전체가 멈추면 안 된다.
    assert attempt_id not in {target.auction.attempt_id for target in inputs.targets}


def test_열린_트랜잭션_위에서는_core_읽기를_시작하지_않는다(
    pipeline_services: PipelineServices,
) -> None:
    with pipeline_services.connection.cursor() as cursor:
        cursor.execute("select 1")
    with pytest.raises(LearnedPickReadScopeError):
        read_value_inputs(
            pipeline_services.connection,
            as_of=BEFORE_ROSTER_DEADLINE,
            award_month_index=ROSTER_MONTH,
            window_months=1,
        )
    pipeline_services.connection.rollback()
