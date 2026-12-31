"""모듈 책임: 활성 값 build의 줄 가운데 입력이 그대로여서 다시 계산하지 않고 다음 build에 옮겨 적을 것을 고른다(ADR 0148 결정 2).

처음 계산한 값을 마감까지 지킨다. 새 모형이 활성화되거나 업체의 지난 회차가 늘어도 이미 있는 줄은 옮긴다. 다시 계산하는 까닭은 둘뿐이다. 규칙이
바뀐 것은 부르는 쪽(`values_job`)이 먼저 보고, 여기서는 공고의 관측 열이 바뀌었는지를 본다. 개정본 번호는 바뀌었어도 열이 모두 같으면 같은 입력이다. 옮긴 줄에는 최신 개정본 번호를 적는다. 서버는
값이 쓴 개정본과 최신 개정본의 게시·마감·개찰 시각을 초까지 견주는데 계산 입력은 분까지만 담으므로, 옛 번호를 남기면 모두 다시 계산했을
때는 쓰일 값을 서버가 쓰지 않을 수 있다. 고른 모형(`model_build_id`)과 계산한 build(`computed_in_build_id`)는 바꾸지 않는다 — 어느 모형으로
언제 계산했는지는 옮겨도 그대로다. 그래서 활성 build 하나에 두 모형의 줄이 함께 있을 수 있다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import replace
from decimal import Decimal
from typing import Any

from eatbid.learned_pick.market import AuctionInput
from eatbid.learned_pick.reader import LearnedPickReadScopeError, read_revision_inputs
from eatbid.learned_pick.store import LearnedPickValueRow
from eatbid.transaction_scope import require_idle

# (업체, 공고) → 옮겨 적을 줄.
CarriedValues = Mapping[tuple[int, int], LearnedPickValueRow]

_BUILD_VALUES_SQL = """
select supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths,
       expected_position_wins, memory_round_count, model_build_id, ticket_multiples, computed_in_build_id
  from mart.learned_pick_value
 where build_id = %(build_id)s and auction_attempt_id = any(%(attempts)s)
   and ticket_multiples is not null
"""


def read_carried_values(
    connection: Any, build_id: int, targets: Sequence[AuctionInput]
) -> CarriedValues:
    """build 하나의 줄 가운데 대상 공고이고 입력이 최신 개정본과 같은 것만 최신 개정본 번호로 바꿔 낸다."""
    latest = {target.attempt_id: target for target in targets}
    require_idle(
        connection,
        message="learned pick carry read requires an idle connection",
        error_type=LearnedPickReadScopeError,
    )
    with connection.transaction(), connection.cursor() as cursor:
        cursor.execute("set transaction read only")
        cursor.execute(
            _BUILD_VALUES_SQL, {"build_id": build_id, "attempts": list(latest)}
        )
        rows = [_value_row(row) for row in cursor.fetchall()]
        older = {row.auction_revision_id for row in rows} - {
            target.revision_id for target in targets
        }
        used = read_revision_inputs(cursor, sorted(older)) if older else {}
    return {
        (row.supplier_party_id, row.auction_attempt_id): replace(
            row, auction_revision_id=latest[row.auction_attempt_id].revision_id
        )
        for row in rows
        if _same_input(row, latest[row.auction_attempt_id], used)
    }


def _same_input(
    row: LearnedPickValueRow, latest: AuctionInput, used: Mapping[int, AuctionInput]
) -> bool:
    if row.auction_revision_id == latest.revision_id:
        return True
    before = used.get(row.auction_revision_id)
    return (
        before is not None and replace(before, revision_id=latest.revision_id) == latest
    )


def _value_row(row: Sequence[Any]) -> LearnedPickValueRow:
    firm, attempt, revision, multiple, wins, memory, model, tickets, computed_in = row
    return LearnedPickValueRow(
        supplier_party_id=int(firm),
        auction_attempt_id=int(attempt),
        auction_revision_id=int(revision),
        multiple_ten_thousandths=int(multiple),
        expected_position_wins=Decimal(wins),
        memory_round_count=int(memory),
        model_build_id=int(model),
        ticket_multiples=tuple(int(ticket) for ticket in tickets),
        computed_in_build_id=int(computed_in),
    )
