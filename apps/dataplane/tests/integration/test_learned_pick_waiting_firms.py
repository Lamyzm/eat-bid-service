"""5분 회차가 활성 값 build에 없는 업체나 공고가 있을 때만 계산하고, 정규 회차·월 학습·실패와 겹쳐도 같은 일을 두 번 하지 않는지 실제
PostgreSQL로 확인한다(#1535, #1614, ADR 0148 결정 2).

두 회차는 같은 mutex를 잡으므로 동시에 돌지 않는다. 그래서 겹침은 "누가 먼저 mutex를 잡았나"의 두 순서로 본다.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pytest

from eatbid.learned_pick import values_job
from eatbid.learned_pick.store import PsycopgLearnedPickStore

from . import conftest
from . import test_learned_pick_tickets as tickets
from .conftest import PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import _publish
from .test_learned_pick_tickets import (
    JANUARY,
    JANUARY_OPENING,
    FakeEngine,
    _active_value_build,
    _build,
    _computed_in,
    _latest_revision,
    _notice,
    _party,
    _rows,
)
from .test_learned_pick_train import FakeTrainer, _train

# 활성 모형을 바꾸므로 다른 파일과 DB를 나눠 쓰지 않는다.
migrated_db = conftest.fresh_db
# 같은 계산 대역과 모형을 쓴다.
store = tickets.store
engine = tickets.engine
frozen = tickets.frozen

# 서울 2026-12-11 00:00. 그날 입찰이 시작되는 공고가 처음 들어오는 회차다(ADR 0133).
MIDNIGHT_KST = datetime(2026, 12, 10, 15, 0, tzinfo=UTC)


def _wait_round(
    services: PipelineServices, store: PsycopgLearnedPickStore, **options: Any
) -> Any:
    return _build(services, store, only_if_waiting=True, **options)


def _forbid_past_market(monkeypatch: pytest.MonkeyPatch) -> None:
    def reads_past_market(*_: Any, **__: Any) -> Any:
        raise AssertionError("지난 시장을 읽었다")

    monkeypatch.setattr(values_job, "read_value_inputs", reads_past_market)


def _value_builds(services: PipelineServices) -> int:
    ((count,),) = fetch_all(
        services,
        "select count(*) from mart.build where mart_name = 'learned_pick_value'",
    )
    return int(count)


def _assert_skips(
    services: PipelineServices,
    store: PsycopgLearnedPickStore,
    monkeypatch: pytest.MonkeyPatch,
    **options: Any,
) -> None:
    """지난 시장을 읽지 않고 build도 만들지 않고 끝나는지 본다."""
    active = _active_value_build(services)
    builds = _value_builds(services)
    with monkeypatch.context() as patch:
        _forbid_past_market(patch)
        result = _wait_round(services, store, **options)
    assert (result.status, result.reason) == ("skipped", "nothing-waiting")
    assert _active_value_build(services) == active
    assert _value_builds(services) == builds


def test_기다리는_것이_없으면_새_발행이_있어도_지난_시장을_읽지_않고_build도_만들지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    _party(services)
    _notice(services, base_amount=1_000_011)
    _build(services, store)
    _publish(services)
    engine.asked.clear()

    _assert_skips(services, store, monkeypatch)
    assert engine.asked == []


# 반영은 배치마다 커밋하므로 발행이 끝나기 전에도 core에 새 공고가 보인다. 그때는 (발행, 모형, 업체)가 활성 build와 같다.
@pytest.mark.parametrize("publication_finished", [True, False])
def test_자정에_들어온_공고가_다음_5분_회차에_값을_얻고_이미_만든_값은_바뀌지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
    publication_finished: bool,
) -> None:
    services = pipeline_services
    firm = _party(services)
    old, _ = _notice(services, base_amount=1_000_061)
    regular = _build(services, store)
    before = _rows(services, regular.build_id, {old})
    new, _ = _notice(services, base_amount=1_000_062)
    if publication_finished:
        _publish(services)
    engine.asked.clear()

    waited = _wait_round(services, store, as_of=MIDNIGHT_KST)

    assert waited.status == "active" and waited.build_id != regular.build_id
    assert _active_value_build(services) == waited.build_id
    assert engine.take_asked({old, new}) == {(firm, new)}
    assert (firm, new) in _rows(services, waited.build_id, {new})
    assert _rows(services, waited.build_id, {old}) == before
    assert _computed_in(services, waited.build_id, {old, new}) == {
        (firm, old): regular.build_id,
        (firm, new): waited.build_id,
    }
    # 5분 회차가 먼저 mutex를 잡은 순서다.
    _assert_skips(services, store, monkeypatch, as_of=MIDNIGHT_KST)
    after = _build(services, store, as_of=MIDNIGHT_KST)
    assert (after.reason, after.build_id) == ("already-active", waited.build_id)


@pytest.mark.parametrize("publication_finished", [True, False])
def test_정규_회차가_새_공고를_먼저_다뤘으면_5분_회차는_할_일이_없다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
    publication_finished: bool,
) -> None:
    services = pipeline_services
    firm = _party(services)
    old, _ = _notice(services, base_amount=1_000_071)
    _build(services, store)
    new, _ = _notice(services, base_amount=1_000_072)
    if publication_finished:
        _publish(services)
    engine.asked.clear()

    regular = _build(services, store)

    assert engine.take_asked({old, new}) == {(firm, new)}
    assert _active_value_build(services) == regular.build_id
    _assert_skips(services, store, monkeypatch)


def test_정정된_공고만_다시_계산하고_나머지_값은_그대로다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    firm = _party(services)
    corrected, external_bid_id = _notice(services, base_amount=1_000_081)
    kept, _ = _notice(services, base_amount=1_000_082)
    regular = _build(services, store)
    before = _rows(services, regular.build_id, {corrected, kept})
    _notice(services, base_amount=1_000_083, external_bid_id=external_bid_id)
    engine.asked.clear()

    waited = _wait_round(services, store)

    assert engine.take_asked({corrected, kept}) == {(firm, corrected)}
    after = _rows(services, waited.build_id, {corrected, kept})
    assert after[(firm, kept)] == before[(firm, kept)]
    assert after[(firm, corrected)][:2] == (
        _latest_revision(services, corrected),
        9983,
    )
    _assert_skips(services, store, monkeypatch)


def test_기억이_모자란_업체만_있으면_새_공고가_들어와도_헛돌지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    engine.below_memory.add(_party(services))
    _notice(services, base_amount=1_000_091)
    _build(services, store)
    _notice(services, base_amount=1_000_092)

    _assert_skips(services, store, monkeypatch)


def test_값을_만들던_업체의_기억이_모자라지면_한_번만_돌고_멈춘다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    firm = _party(services)
    old, _ = _notice(services, base_amount=1_000_093)
    regular = _build(services, store)
    before = _rows(services, regular.build_id, {old})
    engine.below_memory.add(firm)
    new, _ = _notice(services, base_amount=1_000_094)

    waited = _wait_round(services, store)

    assert waited.firms_below_memory_minimum == (firm,)
    assert _rows(services, waited.build_id, {old, new}) == before
    _notice(services, base_amount=1_000_095)
    _assert_skips(services, store, monkeypatch)


@pytest.mark.parametrize(
    "outside_target",
    ["floor_rate = 88", "source_status = '공고취소'"],
    ids=["하한율 88", "공고취소"],
)
def test_값을_만들지_않는_공고는_기다리는_것이_아니다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
    outside_target: str,
) -> None:
    services = pipeline_services
    _party(services)
    _notice(services, base_amount=1_000_096)
    _build(services, store)
    attempt, _ = _notice(services, base_amount=1_000_097)
    with services.connection.transaction(), services.connection.cursor() as cursor:
        cursor.execute(
            f"update core.auction_revision set {outside_target} where auction_attempt_id = %s",
            (attempt,),
        )

    _assert_skips(services, store, monkeypatch)


def test_막_등록한_업체만_계산하고_바로_뒤의_정규_회차와_다음_5분_회차는_할_일이_없다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    first_firm = _party(services)
    mine = {_notice(services, base_amount=1_000_020 + i)[0] for i in range(2)}
    regular = _build(services, store)
    before = _rows(services, regular.build_id, mine)
    engine.asked.clear()
    second_firm = _party(services)

    waited = _wait_round(services, store)

    assert waited.build_id not in {None, regular.build_id}
    assert engine.take_asked(mine) == {(second_firm, attempt) for attempt in mine}
    rows = _rows(services, waited.build_id, mine)
    # 먼저 있던 업체의 값은 앞 build와 같다.
    assert {pair: row for pair, row in rows.items() if pair[0] == first_firm} == before
    assert {firm for firm, _ in rows} == {first_firm, second_firm}

    # 5분 회차가 먼저 mutex를 잡은 순서다.
    after = _build(services, store)
    assert (after.reason, after.build_id) == ("already-active", waited.build_id)
    assert _wait_round(services, store).reason == "nothing-waiting"
    assert engine.asked == []


def test_정규_회차가_먼저_새_업체를_다뤘거나_기억이_모자란_업체면_5분_회차는_건너뛴다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    _party(services)
    _notice(services, base_amount=1_000_031)
    _build(services, store)
    _party(services)
    _build(services, store)
    assert _wait_round(services, store).reason == "nothing-waiting"

    # 값을 만들지 못한 업체도 결과가 남으므로 5분마다 다시 계산하지 않는다.
    newcomer = _party(services)
    engine.below_memory.add(newcomer)
    waited = _wait_round(services, store)
    assert waited.firms_below_memory_minimum == (newcomer,)
    assert _wait_round(services, store).reason == "nothing-waiting"


def test_월_학습을_기다린_5분_회차는_이미_만든_목록을_옮기고_새_업체만_새_모형으로_계산하며_학습에_이은_값_계산은_할_일이_없다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    first_firm = _party(services)
    january, _ = _notice(services, base_amount=1_000_041, opened_at=JANUARY_OPENING)
    december = _build(services, store)
    second_firm = _party(services)
    trained = _train(services, store, FakeTrainer(), "2027-01")
    engine.asked.clear()

    # 학습 단계가 mutex를 놓은 순간 먼저 기다리던 5분 회차가 잡는다. 학습에 이은 값 계산은 그 뒤다.
    waited = _wait_round(services, store, as_of=JANUARY)

    assert waited.model_build_id == trained.build_id != december.model_build_id
    assert engine.take_asked({january}) == {(second_firm, january)}
    before = _rows(services, december.build_id, {january})
    after = _rows(services, waited.build_id, {january})
    assert after[(first_firm, january)] == before[(first_firm, january)]
    following = _build(services, store, as_of=JANUARY)
    assert (following.reason, following.build_id) == ("already-active", waited.build_id)


def test_5분_회차가_이어서_실패해도_활성_build가_그대로이고_같은_발행의_실패_기록은_하나다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    _party(services)
    notice, _ = _notice(services, base_amount=1_000_051)
    regular = _build(services, store)
    newcomer = _party(services)
    engine.breaks_at_firm = newcomer
    failed_before = _failed_builds(services)

    for _ in range(3):
        with pytest.raises(RuntimeError, match="계산 중 멈춤"):
            _wait_round(services, store)

    assert _active_value_build(services) == regular.build_id
    # 같은 발행의 실패는 앞 기록을 갈아 끼운다. 실패 기록은 5분마다가 아니라 새 발행마다 하나씩 남는다.
    assert _failed_builds(services) == failed_before + 1

    engine.breaks_at_firm = None
    recovered = _wait_round(services, store)
    assert _active_value_build(services) == recovered.build_id
    assert (newcomer, notice) in _rows(services, recovered.build_id, {notice})
    assert _failed_builds(services) == failed_before


def _failed_builds(services: PipelineServices) -> int:
    ((count,),) = fetch_all(
        services,
        "select count(*) from mart.build where mart_name = 'learned_pick_value' and status = 'failed'",
    )
    return int(count)
