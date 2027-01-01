"""값 build가 입력이 그대로인 공고의 줄을 앞 build에서 옮기고 나머지만 계산하는지 실제 PostgreSQL로 확인한다(#1531, ADR 0148 결정 2).

계산식은 단위 시험이 연구 정답과 견준다. 여기서는 계산 엔진만 "기초금액으로 정해지는 가짜 값"으로 바꿔, 어느 (업체, 공고)를 계산하라고
넘겼는지와 저장된 줄이 전부 계산했을 때와 같은지를 본다. 공고는 이 파일이 직접 심고, 다른 시험이 남긴 공고는 비교에서 뺀다.
"""

from __future__ import annotations

from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import uuid4

import psycopg
import pytest

from eatbid.learned_pick import values_job
from eatbid.learned_pick.engine import LearnedPick, LearnedPickTickets
from eatbid.learned_pick.market import AuctionInput
from eatbid.learned_pick.store import LearnedPickBuildPlan, PsycopgLearnedPickStore
from eatbid.learned_pick.tickets import TICKET_COUNT
from eatbid.mart.history_schedule import read_history_schedule
from eatbid.source.eat.code_schemes import ELIGIBILITY_AREA

from .conftest import MigratedDatabase, PipelineServices
from .mart_seed import code_value, seed_evidence, seed_organization, seed_round
from .mart_support import fetch_all
from .test_learned_pick import (
    BUILD_SHA,
    ROSTER_AREA,
    _enable,
    _end_all_passes,
    _import_model,
    _publish,
    _tick,
)
from .test_learned_pick_train import FakeTrainer, _train

# 동결 모형의 달(2026-12)에 마감 전인 공고가 있으려면 읽는 기준 시각이 그 달 안이어야 한다. build 시각은 단조 시계를 그대로 쓴다.
DECEMBER = datetime(2026, 12, 10, tzinfo=UTC)
DECEMBER_OPENING = datetime(2026, 12, 21, 2, 0, tzinfo=UTC)
JANUARY = datetime(2027, 1, 3, tzinfo=UTC)
JANUARY_OPENING = datetime(2027, 1, 12, 2, 0, tzinfo=UTC)

Pair = tuple[int, int]


@dataclass
class FakeEngine:
    """기초금액의 끝 두 자리로 값을 정하는 엔진이다. 계산하라고 받은 (업체, 공고)를 적어 둔다."""

    asked: list[Pair] = field(default_factory=list)
    breaks_at_firm: int | None = None
    # 학습 기억이 모자라 값을 만들지 못하는 업체다.
    below_memory: set[int] = field(default_factory=set)

    def __call__(self, *_: Any) -> FakeEngine:
        return self

    def pick_with_tickets(
        self, firm: int, targets: Sequence[AuctionInput]
    ) -> list[LearnedPickTickets] | None:
        if firm == self.breaks_at_firm:
            raise RuntimeError("계산 중 멈춤")
        if firm in self.below_memory:
            return None
        self.asked.extend((firm, target.attempt_id) for target in targets)
        return [self._result(target) for target in targets]

    @staticmethod
    def _result(target: AuctionInput) -> LearnedPickTickets:
        assert target.base_amount is not None
        multiple = 9900 + int(target.base_amount) % 100
        return LearnedPickTickets(
            pick=LearnedPick(
                attempt_id=target.attempt_id,
                revision_id=target.revision_id,
                multiple=multiple,
                seat_value=0.125,
                margin=0.01,
                memory_rounds=80,
            ),
            multiples=(multiple, *range(10001, 10000 + TICKET_COUNT)),
        )

    def take_asked(self, attempts: set[int]) -> set[Pair]:
        """지금까지 받은 짝 가운데 이 시험이 심은 공고의 것만 내고 비운다."""
        mine = {pair for pair in self.asked if pair[1] in attempts}
        self.asked.clear()
        return mine


@pytest.fixture
def engine(monkeypatch: pytest.MonkeyPatch) -> FakeEngine:
    fake = FakeEngine()
    monkeypatch.setattr(values_job, "LearnedPickEngine", fake)
    return fake


@pytest.fixture
def store(
    pipeline_services: PipelineServices, migrated_db: MigratedDatabase
) -> PsycopgLearnedPickStore:
    return PsycopgLearnedPickStore(pipeline_services.connection, migrated_db.connect)


@pytest.fixture
def frozen(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore
) -> Iterator[int]:
    """동결 모형이 활성인 채로 시작하고, 이 시험이 다른 달 모형을 물렸더라도 동결 모형으로 돌려놓고 끝낸다."""
    _end_all_passes(pipeline_services)
    _publish(pipeline_services)
    yield _import_model(pipeline_services, store)
    _end_all_passes(pipeline_services)
    _publish(pipeline_services)
    _import_model(pipeline_services, store)


def _notice(
    services: PipelineServices,
    *,
    base_amount: int,
    external_bid_id: str | None = None,
    opened_at: datetime = DECEMBER_OPENING,
    areas: Sequence[str] = (ROSTER_AREA,),
) -> tuple[int, str]:
    """마감 전 공고 하나(또는 그 새 개정본)를 참가제한지역 `areas`로 심고 (공고 시도, 원천 번호)를 낸다."""
    external_bid_id = external_bid_id or f"tickets-{uuid4().hex}"
    attempt_id = seed_round(
        services,
        seed_evidence(services),
        organization_id=_organization(services),
        opened_at=opened_at,
        awarded_rate=None,
        base_amount=Decimal(base_amount),
        external_bid_id=external_bid_id,
        eligibility_area_code_value_ids=[
            code_value(services, namespace=ELIGIBILITY_AREA.namespace, code=area)
            for area in areas
        ],
    )
    with services.connection.transaction(), services.connection.cursor() as cursor:
        # 아직 열리지 않은 공고라 예정가격이 없다. 게시·마감 시각은 개정본마다 같아야 "입력이 그대로"가 된다.
        cursor.execute(
            """
            update core.auction_revision
               set planned_amount = null, deadline_at = %s,
                   announced_at = timestamptz '2026-12-01 00:00:00+00'
             where auction_attempt_id = %s
            """,
            (opened_at, attempt_id),
        )
    return attempt_id, external_bid_id


def _organization(services: PipelineServices) -> int:
    found = fetch_all(
        services,
        "select organization_id from core.organization where canonical_name = '값 목록 시험 기관'",
    )
    return (
        int(found[0][0]) if found else seed_organization(services, "값 목록 시험 기관")
    )


def _party(services: PipelineServices, *, areas: Sequence[str] = (ROSTER_AREA,)) -> int:
    """대상 업체 하나를 새로 세우고 이용권과 `areas`의 자리를 준다."""
    party_id = seed_evidence(services).supplier_party_id
    _enable(services, party_id, areas=areas)
    return party_id


def _build(
    services: PipelineServices,
    store: PsycopgLearnedPickStore,
    *,
    as_of: datetime = DECEMBER,
    only_if_waiting: bool = False,
) -> Any:
    return values_job.build_learned_pick_values(
        services.connection,
        store,
        as_of=as_of,
        built_at=_tick(),
        build_sha=BUILD_SHA,
        only_if_waiting=only_if_waiting,
    )


def _rows(
    services: PipelineServices, build_id: int, attempts: set[int]
) -> dict[Pair, tuple[Any, ...]]:
    return {
        (int(firm), int(attempt)): tuple(rest)
        for firm, attempt, *rest in fetch_all(
            services,
            """
            select supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths,
                   expected_position_wins, memory_round_count, model_build_id, ticket_multiples
              from mart.learned_pick_value
             where build_id = %s and auction_attempt_id = any(%s)
            """,
            (build_id, list(attempts)),
        )
    }


def _computed_in(
    services: PipelineServices, build_id: int, attempts: set[int]
) -> dict[Pair, int]:
    """줄마다 실제로 계산한 build다."""
    return {
        (int(firm), int(attempt)): int(computed_in)
        for firm, attempt, computed_in in fetch_all(
            services,
            """
            select supplier_party_id, auction_attempt_id, computed_in_build_id
              from mart.learned_pick_value
             where build_id = %s and auction_attempt_id = any(%s)
            """,
            (build_id, list(attempts)),
        )
    }


def _latest_revision(services: PipelineServices, attempt_id: int) -> int:
    ((revision,),) = fetch_all(
        services,
        "select max(auction_revision_id) from core.auction_revision where auction_attempt_id = %s",
        (attempt_id,),
    )
    return int(revision)


def _open(
    services: PipelineServices, store: PsycopgLearnedPickStore, calc_version: str
) -> tuple[LearnedPickBuildPlan, int]:
    """최신 발행에 값 build 하나를 열어 둔다. 활성 build의 줄은 DB가 고치지 못하게 막으므로 시험용 줄은 여기에 쓴다."""
    latest = read_history_schedule(services.connection).latest
    assert latest is not None
    at = _tick()
    plan = LearnedPickBuildPlan(
        mart_name="learned_pick_value",
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=calc_version,
        builder_version=BUILD_SHA,
        as_of=at,
        started_at=at,
        computed_at=at,
    )
    return plan, store.open_build(plan).build_id


def _build_with_old_code(
    services: PipelineServices,
    store: PsycopgLearnedPickStore,
    pairs: set[Pair],
    model_build_id: int,
) -> int:
    """목록이 없던 코드가 하던 대로 값 build를 만들어 활성화한다. insert문은 그 코드의 것 그대로다."""
    plan, build_id = _open(
        services, store, f"k2v1-m{model_build_id}-f{uuid4().hex[:8]}"
    )
    firms = {firm for firm, _ in pairs}
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.executemany(
            """
            insert into mart.learned_pick_value
              (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
               multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
            values (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                (
                    build_id,
                    firm,
                    attempt,
                    _latest_revision(services, attempt),
                    9921,
                    Decimal("0.123457"),
                    276,
                    model_build_id,
                )
                for firm, attempt in sorted(pairs)
            ],
        )
        cursor.executemany(
            """
            insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome)
            values (%s, %s, 'computed')
            """,
            [(build_id, firm) for firm in sorted(firms)],
        )
    store.verify_build(plan, build_id, len(pairs), firm_count=len(firms))
    store.activate_build(plan, build_id)
    return build_id


def _active_value_build(services: PipelineServices) -> int:
    ((build_id,),) = fetch_all(
        services,
        "select build_id from mart.build where mart_name = 'learned_pick_value' and status = 'active'",
    )
    return int(build_id)


def test_새_공고와_입력이_바뀐_공고와_새_업체만_계산하고_전부_계산한_것과_같은_줄을_쓴다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    kept, _ = _notice(services, base_amount=1_000_011)
    same_input, same_input_no = _notice(services, base_amount=1_000_022)
    changed, changed_no = _notice(services, base_amount=1_000_033)
    first_firm = _party(services)
    mine = {kept, same_input, changed}

    first = _build(services, store)

    assert engine.take_asked(mine) == {(first_firm, attempt) for attempt in mine}
    assert first.carried_count == 0

    # 새 발행이 셋을 바꾼다: 입력이 같은 새 개정본, 기초금액이 바뀐 개정본, 처음 보는 공고. 대상 업체도 하나 는다.
    _publish(services)
    _notice(services, base_amount=1_000_022, external_bid_id=same_input_no)
    _notice(services, base_amount=1_000_044, external_bid_id=changed_no)
    added, _ = _notice(services, base_amount=1_000_055)
    mine.add(added)
    second_firm = _party(services)

    second = _build(services, store)

    assert engine.take_asked(mine) == {
        (first_firm, changed),
        (first_firm, added),
        *((second_firm, attempt) for attempt in mine),
    }
    assert second.build_id not in {None, first.build_id}
    rows = _rows(services, second.build_id, mine)
    assert set(rows) == {
        (firm, attempt) for firm in (first_firm, second_firm) for attempt in mine
    }
    # 옮긴 줄도 최신 개정본 번호를 적는다. 서버가 값이 쓴 개정본과 최신 개정본의 입력을 견주기 때문이다.
    assert {pair: row[0] for pair, row in rows.items()} == {
        pair: _latest_revision(services, pair[1]) for pair in rows
    }
    assert rows[first_firm, changed][1] == 9944
    # 옮긴 줄은 앞서 계산한 build를, 새로 계산한 줄은 이번 build를 가리킨다.
    carried = {(first_firm, kept), (first_firm, same_input)}
    assert _computed_in(services, second.build_id, mine) == {
        pair: first.build_id if pair in carried else second.build_id for pair in rows
    }
    assert all(row[-1][0] == row[1] for row in rows.values())

    # 옛 코드로 롤백했다가 다시 배포하면 옮길 줄이 없어 모두 계산한다. 그 줄이 위에서 섞어 만든 줄과 같다.
    _build_with_old_code(services, store, set(rows), frozen)
    whole = _build(services, store)
    assert whole.carried_count == 0
    assert engine.take_asked(mine) == set(rows)
    assert _rows(services, whole.build_id, mine) == rows


def test_두_번_돌려도_그대로이고_발행만_새로우면_계산_없이_모두_옮긴다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    mine = {_notice(services, base_amount=1_000_000 + i)[0] for i in range(3)}
    firm = _party(services)
    first = _build(services, store)
    rows = _rows(services, first.build_id, mine)
    assert engine.take_asked(mine) == set(rows) == {(firm, attempt) for attempt in mine}

    again = _build(services, store)
    assert (again.reason, again.build_id) == ("already-active", first.build_id)

    _publish(services)
    carried = _build(services, store)

    assert carried.build_id != first.build_id
    assert engine.asked == []
    assert carried.carried_count == carried.row_count == first.row_count
    assert _rows(services, carried.build_id, mine) == rows

    # 여러 번 옮겨도 처음 계산한 build를 잃지 않는다.
    _publish(services)
    again_carried = _build(services, store)
    assert set(_computed_in(services, again_carried.build_id, mine).values()) == {
        first.build_id
    }


def test_계산_중에_실패하면_활성_build와_그_줄이_그대로이고_다음_회차가_이어_만든다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    old, _ = _notice(services, base_amount=1_000_061)
    first_firm = _party(services)
    first = _build(services, store)
    before = _rows(services, first.build_id, {old})
    added, _ = _notice(services, base_amount=1_000_062)
    # 업체는 번호 순으로 계산하므로 앞 업체를 다 만든 뒤에 멈춘다.
    second_firm = _party(services)
    engine.breaks_at_firm = second_firm

    with pytest.raises(RuntimeError, match="계산 중 멈춤"):
        _build(services, store)

    assert _active_value_build(services) == first.build_id
    assert _rows(services, first.build_id, {old, added}) == before

    engine.breaks_at_firm = None
    engine.asked.clear()
    recovered = _build(services, store)
    assert _active_value_build(services) == recovered.build_id
    assert engine.take_asked({old, added}) == {
        (first_firm, added),
        (second_firm, old),
        (second_firm, added),
    }


def test_다음_달_공고를_앞_달_모형으로_계산하고_모형이_바뀐_뒤에도_이미_만든_목록을_그대로_둔다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    december, _ = _notice(services, base_amount=1_000_071)
    kept, _ = _notice(services, base_amount=1_000_072, opened_at=JANUARY_OPENING)
    changed, changed_no = _notice(
        services, base_amount=1_000_073, opened_at=JANUARY_OPENING
    )
    mine = {december, kept, changed}
    firm, thin_firm = sorted((_party(services), _party(services)))
    both = (firm, thin_firm)

    first = _build(services, store)

    assert (first.model_build_id, first.award_month) == (frozen, "2026-12")
    assert engine.take_asked(mine) == {(f, attempt) for f in both for attempt in mine}
    before = _rows(services, first.build_id, mine)

    # 달이 바뀌어 새 모형이 활성이 된다. 한 업체는 새 달의 기억이 모자라고, 공고 하나는 정정되고 하나는 새로 올라온다.
    trained = _train(services, store, FakeTrainer(), "2027-01")
    assert (trained.status, trained.reason) == ("active", None)
    _publish(services)
    _notice(
        services,
        base_amount=1_000_074,
        external_bid_id=changed_no,
        opened_at=JANUARY_OPENING,
    )
    added, _ = _notice(services, base_amount=1_000_075, opened_at=JANUARY_OPENING)
    mine.add(added)
    engine.below_memory.add(thin_firm)

    second = _build(services, store, as_of=JANUARY)

    assert (second.model_build_id, second.award_month) == (trained.build_id, "2027-01")
    assert engine.take_asked(mine) == {(firm, changed), (firm, added)}
    rows = _rows(services, second.build_id, mine)
    # 기억이 모자란 업체도 앞서 만든 목록은 남는다. 정정된 공고와 새 공고의 값만 없다. 12월 공고는 마감이 지나 대상이 아니다.
    assert set(rows) == {
        (firm, kept),
        (firm, changed),
        (firm, added),
        (thin_firm, kept),
    }
    for f in both:
        assert rows[f, kept] == before[f, kept]
        assert _computed_in(services, second.build_id, {kept})[f, kept] == (
            first.build_id
        )
    assert {rows[firm, attempt][-2] for attempt in (changed, added)} == {
        trained.build_id
    }
    assert second.firms_below_memory_minimum == (thin_firm,)

    # 그 뒤 회차에서도 앞 달 모형의 목록과 새 모형의 목록이 함께 남는다.
    _publish(services)
    third = _build(services, store, as_of=JANUARY)
    assert engine.take_asked(mine) == set()
    assert _rows(services, third.build_id, mine) == rows


def test_모형만_바뀌고_발행이_그대로여도_새_build를_만들고_줄을_모두_옮긴다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    notice, _ = _notice(services, base_amount=1_000_081, opened_at=JANUARY_OPENING)
    _party(services)
    first = _build(services, store, as_of=JANUARY)
    trained = _train(services, store, FakeTrainer(), "2027-01")
    engine.asked.clear()

    second = _build(services, store, as_of=JANUARY)

    # 운영 기대 `learned-pick-value-lag`가 값 build를 모형보다 뒤에 만들었는지 본다. 옮길 것뿐이어도 build는 새로 만든다.
    assert second.build_id != first.build_id
    assert second.model_build_id == trained.build_id
    assert engine.asked == []
    assert _rows(services, second.build_id, {notice}) == _rows(
        services, first.build_id, {notice}
    )


def test_줄을_옮겨도_공고의_값이_처음_만들어진_시각은_밀리지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    notice, external_bid_id = _notice(services, base_amount=1_000_091)
    _party(services)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            """
            insert into ingest.attempt_first_seen
              (source_system, external_bid_id, first_run_id, first_observation_id, first_listed_at)
            select 'eat', %s, o.run_id, o.observation_id, now()
              from core.auction_revision r join ingest.raw_observation o using (observation_id)
             where r.auction_attempt_id = %s
            """,
            (external_bid_id, notice),
        )
    try:
        first = _build(services, store)
        first_valued = _first_valued_at(services, external_bid_id)
        ((activated_at,),) = fetch_all(
            services,
            "select activated_at from mart.build where build_id = %s",
            (first.build_id,),
        )
        assert first_valued == activated_at

        _publish(services)
        engine.asked.clear()
        second = _build(services, store)

        assert second.build_id != first.build_id
        assert engine.take_asked({notice}) == set()
        assert _first_valued_at(services, external_bid_id) == first_valued
    finally:
        # 지연 view를 읽는 다른 시험의 표본에 이 공고가 들지 않게 한다.
        with services.connection.transaction(), services.connection.cursor() as cursor:
            cursor.execute(
                "delete from ingest.attempt_first_seen where external_bid_id = %s",
                (external_bid_id,),
            )


def _first_valued_at(services: PipelineServices, external_bid_id: str) -> datetime:
    ((first_valued_at,),) = fetch_all(
        services,
        "select first_valued_at from monitoring.auction_latency where external_bid_id = %s",
        (external_bid_id,),
    )
    return first_valued_at


def test_열을_더한_뒤에도_옛_코드의_쓰기와_읽기가_그대로_동작한다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    notice, _ = _notice(services, base_amount=1_000_095)
    firm = _party(services)
    _build(services, store)

    # 새 코드가 만든 활성 build 위에서 옛 이미지로 롤백한 상황이다.
    old = _build_with_old_code(services, store, {(firm, notice)}, frozen)

    assert _active_value_build(services) == old
    ((multiple, tickets, computed_in),) = fetch_all(
        services,
        """
        select multiple_ten_thousandths, ticket_multiples, computed_in_build_id
          from mart.learned_pick_value where build_id = %s
        """,
        (old,),
    )
    assert (multiple, tickets, computed_in) == (9921, None, None)


def test_목록의_꼴이_틀리면_데이터베이스가_막는다(
    pipeline_services: PipelineServices, store: PsycopgLearnedPickStore, frozen: int
) -> None:
    services = pipeline_services
    notice, _ = _notice(services, base_amount=1_000_021)
    firm = _party(services)
    revision = _latest_revision(services, notice)
    _, build_id = _open(services, store, f"k2v1t1-shape-{uuid4().hex[:8]}")
    right = [9921, *range(10001, 10000 + TICKET_COUNT)]
    wrong: dict[str, tuple[list[Any], int | None]] = {
        "열아홉 개": (right[:-1], build_id),
        "첫 값이 배수와 다름": ([9922, *right[1:]], build_id),
        "칸 밖(위)": ([*right[:-1], 10201], build_id),
        "칸 밖(아래)": ([*right[:-1], 9799], build_id),
        "빈칸": ([*right[:-1], None], build_id),
        "계산한 build 없음": (right, None),
    }

    def insert(tickets: list[Any], computed_in: int | None) -> None:
        with services.connection.transaction(), services.connection.cursor() as cursor:
            cursor.execute(
                """
                insert into mart.learned_pick_value
                  (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths,
                   expected_position_wins, memory_round_count, model_build_id, ticket_multiples,
                   computed_in_build_id)
                values (%s, %s, %s, %s, 9921, 0.1, 80, %s, %s::smallint[], %s)
                """,
                (build_id, firm, notice, revision, frozen, tickets, computed_in),
            )

    for name, (tickets, computed_in) in wrong.items():
        with pytest.raises(psycopg.errors.CheckViolation) as caught:
            insert(tickets, computed_in)
        assert (
            caught.value.diag.constraint_name == "learned_pick_value_tickets_shape"
        ), name
    insert(right, build_id)
    store.fail_build(build_id, "CONFIGURATION")
