"""값을 계정이 든 자리의 지역에 열린 공고에만 만들고, 자리가 바뀌면 다음 계산이 따라가는지 실제 PostgreSQL로 확인한다(#1594, ADR 0156 결정 14).

계산 엔진은 `test_learned_pick_tickets`의 가짜 엔진이다. 어느 (업체, 공고)를 계산하라고 넘겼는지가 곧 계산한 범위다.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from eatbid.learned_pick.reader import read_value_targets
from eatbid.learned_pick.seat_target import opens_in_seat
from eatbid.learned_pick.store import PsycopgLearnedPickStore

from . import conftest
from . import test_learned_pick_tickets as tickets
from .conftest import PipelineServices
from .mart_support import fetch_all
from .test_learned_pick import (
    ROSTER_AREA,
    _enable,
    _firm_outcomes,
    _leave_seats,
    _seat,
)
from .test_learned_pick_tickets import (
    FakeEngine,
    _active_value_build,
    _build,
    _notice,
    _party,
    _rows,
)
from .test_learned_pick_waiting_firms import _assert_skips, _wait_round

migrated_db = conftest.fresh_db
store = tickets.store
engine = tickets.engine
frozen = tickets.frozen

# 경남의 두 시와 다른 도의 시다. 자리의 지역은 시군구이고, `15000`은 경남 전체다.
CHANGWON, GIMHAE, GYEONGNAM = ROSTER_AREA, "15653", "15000"
ANYANG = "08706"
_CASES = (
    Path(__file__).parents[4]
    / "packages"
    / "domain"
    / "src"
    / "geo"
    / "seat-area-cases.json"
)


def _workspace_of(services: PipelineServices, firm: int) -> int:
    ((workspace,),) = fetch_all(
        services,
        "select workspace_id from app.learned_pick_value_target where supplier_party_id = %s",
        (firm,),
    )
    return int(workspace)


def test_지역_코드마다_열리는_자리가_서버_규칙의_표본과_같다(
    pipeline_services: PipelineServices,
) -> None:
    cases = json.loads(_CASES.read_text(encoding="utf-8"))
    opens_at: dict[str, list[str]] = cases["opensAt"]

    opened = fetch_all(
        pipeline_services,
        f"""
        select notice.code, seat.code
          from unnest(%s::text[]) as notice(code)
          join unnest(%s::text[]) as seat(code) on {opens_in_seat("notice.code", "seat.code")}
        """,
        (list(opens_at), cases["seatAreaCodes"]),
    )

    assert {(str(notice), str(seat)) for notice, seat in opened} == {
        (notice, seat) for notice, seats in opens_at.items() for seat in seats
    }


def test_업체마다_자리의_지역에_열린_공고만_계산한다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    changwon, _ = _notice(services, base_amount=1_000_011, areas=(CHANGWON,))
    gimhae, _ = _notice(services, base_amount=1_000_012, areas=(GIMHAE,))
    both, _ = _notice(services, base_amount=1_000_013, areas=(CHANGWON, GIMHAE))
    whole, _ = _notice(services, base_amount=1_000_014, areas=(GYEONGNAM,))
    elsewhere, _ = _notice(services, base_amount=1_000_015, areas=(ANYANG,))
    # 참가제한지역이 없는 공고는 어느 자리에도 열리지 않은 것으로 본다(결정 7).
    unknown, _ = _notice(services, base_amount=1_000_016, areas=())
    mine = {changwon, gimhae, both, whole, elsewhere, unknown}
    in_changwon = _party(services, areas=(CHANGWON,))
    in_gimhae = _party(services, areas=(GIMHAE,))
    # 같은 업체가 두 계정에 등록돼 있으면 두 계정의 지역을 합친다.
    in_both = _party(services, areas=(CHANGWON,))
    _enable(services, in_both, areas=(GIMHAE,))
    seatless = _party(services, areas=())

    built = _build(services, store)

    expected = {
        *((in_changwon, notice) for notice in (changwon, both, whole)),
        *((in_gimhae, notice) for notice in (gimhae, both, whole)),
        *((in_both, notice) for notice in (changwon, gimhae, both, whole)),
    }
    assert engine.take_asked(mine) == expected
    assert set(_rows(services, built.build_id, mine)) == expected
    # 자리가 없는 계정의 업체는 이용권이 있어도 계산 대상이 아니다.
    assert seatless not in read_value_targets(services.connection).target_firms
    assert {firm for firm, _ in _firm_outcomes(services, built.build_id)} == {
        in_changwon,
        in_gimhae,
        in_both,
    }


def test_자리의_품목은_계산할_공고를_좁히지_않고_같은_지역에_자리가_여럿이어도_한_번만_계산한다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    firm = _party(services)
    _seat(services, _workspace_of(services, firm), CHANGWON, item="수산물")
    # 시험 공고에는 품목 코드가 없다.
    notice, _ = _notice(services, base_amount=1_000_021)

    _build(services, store)

    assert [pair for pair in engine.asked if pair[1] == notice] == [(firm, notice)]


def test_자리를_새로_받은_지역의_공고가_다음_5분_회차에_채워지고_이미_만든_값은_바뀌지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    firm = _party(services, areas=(CHANGWON,))
    newcomer = _party(services, areas=())
    changwon, _ = _notice(services, base_amount=1_000_031, areas=(CHANGWON,))
    gimhae, _ = _notice(services, base_amount=1_000_032, areas=(GIMHAE,))
    mine = {changwon, gimhae}
    regular = _build(services, store)
    before = _rows(services, regular.build_id, mine)
    assert set(before) == {(firm, changwon)}
    engine.asked.clear()

    # 지역이 는 계정이다. 발행과 모형은 그대로다.
    _seat(services, _workspace_of(services, firm), GIMHAE)
    widened = _wait_round(services, store)
    assert engine.take_asked(mine) == {(firm, gimhae)}
    assert (
        _rows(services, widened.build_id, mine)[firm, changwon]
        == (before[firm, changwon])
    )
    _assert_skips(services, store, monkeypatch)

    # 자리가 없던 계정이 첫 자리를 받았다.
    _seat(services, _workspace_of(services, newcomer), GIMHAE)
    seated = _wait_round(services, store)
    assert engine.take_asked(mine) == {(newcomer, gimhae)}
    assert set(_rows(services, seated.build_id, mine)) == {
        (firm, changwon),
        (firm, gimhae),
        (newcomer, gimhae),
    }
    _assert_skips(services, store, monkeypatch)


def test_다른_지역에만_새_공고가_올라오면_지난_시장을_읽지_않고_끝난다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    services = pipeline_services
    _party(services, areas=(CHANGWON,))
    _notice(services, base_amount=1_000_041, areas=(CHANGWON,))
    _build(services, store)
    _notice(services, base_amount=1_000_042, areas=(ANYANG,))
    _notice(services, base_amount=1_000_043, areas=())

    _assert_skips(services, store, monkeypatch)


def test_공고의_지역이_정정되면_새_지역의_업체를_계산하고_옛_지역의_업체에는_줄을_남기지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    in_changwon = _party(services, areas=(CHANGWON,))
    in_gimhae = _party(services, areas=(GIMHAE,))
    notice, external_bid_id = _notice(
        services, base_amount=1_000_051, areas=(CHANGWON,)
    )
    first = _build(services, store)
    assert set(_rows(services, first.build_id, {notice})) == {(in_changwon, notice)}
    engine.asked.clear()
    _notice(
        services,
        base_amount=1_000_051,
        external_bid_id=external_bid_id,
        areas=(GIMHAE,),
    )

    corrected = _wait_round(services, store)

    assert engine.take_asked({notice}) == {(in_gimhae, notice)}
    assert set(_rows(services, corrected.build_id, {notice})) == {(in_gimhae, notice)}


def test_자리에서_빠진_업체는_다음_build에서_빠지고_모두_빠지면_계산하지_않는다(
    pipeline_services: PipelineServices,
    store: PsycopgLearnedPickStore,
    engine: FakeEngine,
    frozen: int,
) -> None:
    services = pipeline_services
    stays, leaves = _party(services), _party(services)
    notice, _ = _notice(services, base_amount=1_000_061)
    _build(services, store)
    _leave_seats(services, _workspace_of(services, leaves))

    # 새로 계산할 것은 없으므로 5분 회차가 아니라 정규 회차가 반영한다. 그때까지 남은 줄은 서버가 자리로 막는다.
    regular = _build(services, store)
    assert set(_rows(services, regular.build_id, {notice})) == {(stays, notice)}
    assert [firm for firm, _ in _firm_outcomes(services, regular.build_id)] == [stays]

    _leave_seats(services, _workspace_of(services, stays))
    nobody = _build(services, store)
    assert (nobody.status, nobody.reason) == ("skipped", "no-target-firm")
    assert _active_value_build(services) == regular.build_id
