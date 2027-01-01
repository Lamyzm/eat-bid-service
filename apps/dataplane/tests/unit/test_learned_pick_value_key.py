"""값 build 멱등 판단(같은 활성 build인가, 키에 무엇을 싣나)을 DB 없이 고정한다(ADR 0076 결정 4, ADR 0089 결정 6)."""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

from eatbid.learned_pick.market import AuctionInput
from eatbid.learned_pick.reader import TargetNotice
from eatbid.learned_pick.store import ActiveValueBuild, LearnedPickValueRow
from eatbid.learned_pick.values_job import (
    can_carry_from,
    is_same_value_build,
    value_calc_version,
)
from eatbid.learned_pick.waiting import has_uncarried_notice, has_waiting_firm

RELEASE = uuid4()
PUBLICATION = uuid4()


def _active(
    firms: tuple[int, ...], *, model: int = 7, build_id: int = 40
) -> ActiveValueBuild:
    return ActiveValueBuild(
        build_id=build_id,
        calc_version=value_calc_version(model, firms, 0),
        source_release_id=RELEASE,
        publication_id=PUBLICATION,
        target_firms=tuple(sorted(firms)),
        computed_firms=tuple(sorted(firms)),
    )


def _same(
    active: ActiveValueBuild | None, firms: tuple[int, ...], *, model: int = 7
) -> bool:
    return is_same_value_build(
        active,
        source_release_id=RELEASE,
        publication_id=PUBLICATION,
        model_build_id=model,
        firms=firms,
    )


def test_같은_발행_모형_대상이면_활성_build를_그대로_쓴다() -> None:
    assert _same(_active((3, 1)), (1, 3))


def test_대상_모형_발행_중_하나라도_다르면_새로_만든다() -> None:
    assert not _same(None, (1,))
    assert not _same(_active((1,)), (1, 2))
    assert not _same(_active((1,)), (1,), model=8)
    other_publication = ActiveValueBuild(
        build_id=40,
        calc_version=value_calc_version(7, (1,), 0),
        source_release_id=RELEASE,
        publication_id=uuid4(),
        target_firms=(1,),
        computed_firms=(1,),
    )
    assert not _same(other_publication, (1,))


def test_업체_결과가_없는_옛_build는_같은_대상으로_보지_않는다() -> None:
    # #379 전 build는 업체 결과 줄이 없다. 한 번 다시 만들어 결과 줄을 남긴다.
    assert not _same(_active(()), (1,))


def test_키는_직전_활성_build가_다르면_같은_대상이어도_갈리고_32자_안이다() -> None:
    first = value_calc_version(7, (1, 2), 0)
    returned = value_calc_version(7, (2, 1), 41)

    assert first != returned
    assert value_calc_version(7, (2, 1), 41) == returned
    assert first.startswith("k2v1t1-m7-f")
    assert len(value_calc_version(9_999_999, (1,), 9_999_999)) <= 32


def test_활성_build가_다루지_않은_대상_업체가_있을_때만_기다리는_업체가_있다() -> None:
    assert has_waiting_firm(_active((1,)), (1, 2))
    assert not has_waiting_firm(_active((1, 2)), (2, 1))
    # 이용권이 끝나 대상에서 빠진 업체는 정규 회차가 정리한다.
    assert not has_waiting_firm(_active((1, 2)), (1,))
    # 활성 값 build가 없으면 모두 기다린다.
    assert has_waiting_firm(None, (1,))


def test_모형이_바뀌면_새_build를_만들되_앞_build의_줄은_옮긴다() -> None:
    active = _active((1,), model=7)

    assert not _same(active, (1,), model=8)
    assert can_carry_from(active)


def test_번호의_앞자리만_같은_모형을_같은_모형으로_보지_않는다() -> None:
    assert not _same(_active((1,), model=77), (1,), model=7)


def test_목록이_없던_때의_build는_같은_build로도_옮길_build로도_보지_않는다() -> None:
    before_tickets = ActiveValueBuild(
        build_id=40,
        calc_version="k2v1-m7-f0123abcd",
        source_release_id=RELEASE,
        publication_id=PUBLICATION,
        target_firms=(1,),
        computed_firms=(1,),
    )

    # 배포 뒤 첫 회차가 같은 발행이어도 모두 다시 계산해 목록을 채운다.
    assert not _same(before_tickets, (1,))
    assert not can_carry_from(before_tickets)


def _target(attempt: int, *firms: int) -> TargetNotice:
    return TargetNotice(
        firms=frozenset(firms),
        auction=AuctionInput(
            attempt_id=attempt,
            revision_id=attempt,
            month_index=0,
            floor_rate_percent=90,
            base_amount=Decimal(1_000_000),
            purchaser_organization_id=1,
            announced_kst=None,
            deadline_kst=None,
            opened_kst=None,
            codes={},
            has_category_label=False,
        ),
    )


def _carried(*pairs: tuple[int, int]) -> dict[tuple[int, int], LearnedPickValueRow]:
    return {
        (firm, attempt): LearnedPickValueRow(
            supplier_party_id=firm,
            auction_attempt_id=attempt,
            auction_revision_id=attempt,
            multiple_ten_thousandths=10_000,
            expected_position_wins=Decimal("0.1"),
            memory_round_count=80,
            model_build_id=7,
            ticket_multiples=(10_000,),
            computed_in_build_id=40,
        )
        for firm, attempt in pairs
    }


def test_업체와_대상_공고의_짝_하나라도_옮길_줄이_없으면_기다리는_공고가_있다() -> None:
    targets = (_target(10, 1, 2), _target(11, 1, 2))
    full = _carried((1, 10), (1, 11), (2, 10), (2, 11))

    assert not has_uncarried_notice((1, 2), targets, full)
    assert has_uncarried_notice((1, 2), targets, _carried((1, 10), (1, 11), (2, 10)))
    assert not has_uncarried_notice((1, 2), (), {})
    assert not has_uncarried_notice((), targets, {})


def test_공고가_열리는_지역에_자리가_없는_업체는_기다리는_것이_아니다() -> None:
    targets = (_target(10, 1), _target(11, 2))

    assert not has_uncarried_notice((1, 2), targets, _carried((1, 10), (2, 11)))
    # 업체 1이 공고 11의 지역에 자리를 새로 받았다. 그 짝의 줄만 없다.
    assert has_uncarried_notice(
        (1, 2), (_target(10, 1), _target(11, 1, 2)), _carried((1, 10), (2, 11))
    )
