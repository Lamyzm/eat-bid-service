"""모듈 책임: 값 회차가 새로 만들 (업체, 공고) 줄이 있는지를 지난 시장을 읽기 전에 판단한다(ADR 0148 결정 2).

"기다리는 것"은 둘이다. 활성 값 build가 아직 다루지 않은 대상 업체와, 그 build가 값을 만든 업체에게 옮겨 적을 줄이 없는 대상 공고(새 공고, 입력이
정정된 공고, 업체가 자리를 새로 받은 지역의 공고)다. 공고마다 그 공고가 열리는 지역에 자리가 있는 업체만 본다(ADR 0156 결정 14).

대상 공고를 읽는 질의와 옮길 줄을 고르는 규칙은 값 build가 쓰는 것을 그대로 부른다. 여기서 조건을 따로 적으면 build가 만들지 않는 줄을 기다린다고
보고 5분마다 지난 시장을 다시 읽는다. 학습 기억이 모자란 업체의 새 공고는 만들 값이 없어 세지 않는다.
"""

from __future__ import annotations

from collections.abc import Collection, Sequence
from datetime import datetime
from typing import Any

from eatbid.learned_pick.carry import CarriedValues, read_carried_values
from eatbid.learned_pick.reader import TargetNotice, read_target_notices
from eatbid.learned_pick.store import ActiveValueBuild


def has_waiting_firm(
    active: ActiveValueBuild | None, target_firms: tuple[int, ...]
) -> bool:
    """활성 값 build가 다루지 않은 대상 업체가 있는가. 활성 값 build가 없으면 모두 기다리는 것이다.

    기억이 모자라 값을 만들지 못한 업체도 build의 업체 기록에 있으므로 한 번 다룬 뒤에는 기다리지 않는다.
    """
    return active is None or not set(target_firms) <= set(active.target_firms)


def has_uncarried_notice(
    firms: Collection[int],
    targets: Sequence[TargetNotice],
    carried: CarriedValues,
) -> bool:
    """`firms`가 값을 받을 대상 공고의 짝 가운데 옮겨 적을 줄이 없는 것이 있는가."""
    return any(
        (firm, target.auction.attempt_id) not in carried
        for target in targets
        for firm in target.firms.intersection(firms)
    )


def has_waiting_values(
    connection: Any,
    active: ActiveValueBuild | None,
    target_firms: tuple[int, ...],
    *,
    as_of: datetime,
    carryable: bool,
) -> bool:
    """값 회차가 새로 만들 줄이 있는가. `carryable`은 활성 build의 줄이 지금 규칙의 것이라 옮길 수 있는지다.

    규칙이 바뀌어 옮길 수 없으면 대상 공고 전부가 기다리는 것이다.
    """
    if active is None or has_waiting_firm(active, target_firms):
        return True
    computed = set(active.computed_firms) & set(target_firms)
    if not computed:
        return False
    targets = read_target_notices(connection, as_of=as_of)
    carried = (
        read_carried_values(
            connection, active.build_id, [target.auction for target in targets]
        )
        if carryable
        else {}
    )
    return has_uncarried_notice(computed, targets, carried)
