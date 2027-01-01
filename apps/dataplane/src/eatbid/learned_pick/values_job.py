"""모듈 책임: 활성 모형과 계산 대상 업체로 마감 전 하한 90% 공고의 학습 맞춤 값을 계산해 값 build 하나로 쓰고 원자적으로 활성화한다.

계산 대상 업체는 이용권이 살아 있고 자리가 있는 계정에 등록된 업체 전부다(#827). 업체마다 그 자리의 지역에 열린 공고의 값만 만든다
(`seat_target`, ADR 0156 결정 14). build는 대상 업체마다 값을 만들었는지, 학습 기억이 모자라 건너뛰었는지를 `mart.learned_pick_value_firm`에
남긴다. 자리의 지역에 지금 열린 공고가 없는 업체도 값을 만든 업체로 남는다. 줄은 없다.

대상 공고의 개찰 달은 묻지 않는다. 다음 달에 개찰하는 공고도 지금 활성 모형으로 계산한다(ADR 0148 결정 2). 월말에 올라오는 다음 달 공고가 새 모형을
기다리지 않게 하려는 것이다.

build마다 (업체, 공고) 줄을 모두 새로 쓰지만 모두 계산하지는 않는다. 지금 활성 build가 같은 규칙으로 만든 것이면 입력이 그대로인 공고의 줄을
옮겨 적고(`carry`), 새 공고·입력이 바뀐 공고·새 업체만 활성 모형으로 계산한다. 모형이 바뀌어도 이미 있는 줄은 그대로다. 새 달의 기억이 모자라
새 값을 만들지 못하는 업체도 이미 있는 줄은 남긴다. 같은 공고의 값이 읽는 날에 따라 달라지지 않게 하려는 것이다.

멱등 키는 (입력 발행, 모형 build, 대상 업체 집합)이다(ADR 0076 결정 4). 지금 활성 build가 같은 발행·같은 모형·같은 대상이면 아무것도
쓰지 않고 성공한다. 다르면 `calc_version`이 모형 build와 함께 대상 집합·직전 활성 build의 지문을 싣는다. 직전 활성 build를 싣는 까닭은
대상이 A → B → A로 돌아왔을 때 이미 물린 A build의 키와 겹치지 않게 하려는 것이다 — 물린 build는 되살리지 않으므로 겹치면 새 발행이
올 때까지 예약이 회차마다 멈춘다. 대상은 이용권 기간이 지나거나 업체가 처음 관측되는 것만으로도 바뀌므로 표의 변경 세대로는 이 일을
가를 수 없다.

값을 만들지 않고 성공하는 경우가 셋 있다: 활성 모형이 없다, 계산 대상 업체가 없다, 발행이 하나도 없다. 셋 다 "할 일이 없음"이고 실패가
아니다 — 서버는 활성 값 build가 없으면 지금 계산식으로 물러서고 그 까닭을 응답에 싣는다(결정 6).

5분 회차는 같은 작업을 `only_if_waiting`으로 부른다. 기다리는 업체나 공고(`waiting`)가 있을 때만 이어서 돌고, 없으면 지난 시장을 읽기 전에
끝난다(ADR 0148 결정 2). 같은 발행·모형·대상이어도 기다리는 것이 있으면 새 build를 만든다. 반영은 배치마다 커밋해서 발행이 끝나기 전에도 새 공고가
보인다.
"""

from __future__ import annotations

import hashlib
import math
import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from eatbid.learned_pick.carry import CarriedValues, read_carried_values
from eatbid.learned_pick.engine import LearnedPickEngine, LearnedPickTickets
from eatbid.learned_pick.grid import WINDOW_MONTHS
from eatbid.learned_pick.market import PastMarket, month_name_of
from eatbid.learned_pick.model import (
    AttentionWeights,
    ModelFormatError,
    load_weights,
    weights_sha256,
)
from eatbid.learned_pick.reader import (
    ActiveModel,
    TargetNotice,
    read_value_inputs,
    read_value_targets,
)
from eatbid.learned_pick.results import LearnedPickValuesResult
from eatbid.learned_pick.store import (
    ActiveValueBuild,
    LearnedPickBuildPlan,
    LearnedPickValueFirmRow,
    LearnedPickValueRow,
    PsycopgLearnedPickStore,
)
from eatbid.learned_pick.tickets import TICKET_RULE_VERSION
from eatbid.learned_pick.waiting import has_waiting_values
from eatbid.mart.history_schedule import read_history_schedule

# 배수를 고르는 규칙의 판이다. 특징·곡선·고르기 코드, 지난 시장과 대상 공고를 읽는 질의(`reader`), 예정가 분포 표처럼 같은 원본에서 다른 배수를
# 낼 수 있는 것을 바꾸면 올린다. 잊으면 앞 build에서 옮긴 옛 규칙의 줄과 새 규칙의 줄이 그 공고들이 마감될 때까지 한 build에 섞인다.
# 재생 성적(`value_check`)의 K2 버전에도 들어가므로, 고른 배수가 그대로인 변경(값 목록 등)에서는 올리지 않는다.
VALUE_RULE_VERSION = "k2v1"
WEIGHTS_FORMAT = "npz-v1"
# 1·2등 칸 차이가 이보다 작으면 다른 기계의 실수 연산에서 다른 칸이 나올 수 있다고 보고 세어 둔다(값은 그대로 낸다).
NARROW_MARGIN = 1e-6


def _skipped(reason: str, *, enabled_firms: int = 0) -> LearnedPickValuesResult:
    return LearnedPickValuesResult(
        status="skipped",
        reason=reason,
        build_id=None,
        model_build_id=None,
        award_month=None,
        row_count=0,
        carried_count=0,
        enabled_firms=enabled_firms,
        firms_below_memory_minimum=(),
        target_count=0,
        past_round_count=0,
        past_bid_count=0,
        narrow_margin_count=0,
        smallest_margin=None,
        read_seconds=0.0,
        compute_seconds=0.0,
    )


def _already_active(
    build_id: int, model: ActiveModel, firm_count: int, row_count: int | None = None
) -> LearnedPickValuesResult:
    return LearnedPickValuesResult(
        status="active",
        reason="already-active",
        build_id=build_id,
        model_build_id=model.build_id,
        award_month=month_name_of(model.award_month_index),
        row_count=row_count or 0,
        carried_count=0,
        enabled_firms=firm_count,
        firms_below_memory_minimum=(),
        target_count=0,
        past_round_count=0,
        past_bid_count=0,
        narrow_margin_count=0,
        smallest_margin=None,
        read_seconds=0.0,
        compute_seconds=0.0,
    )


# 값 build 키의 앞머리다. 이것이 같은 build의 줄만 옮긴다.
_RULE = f"{VALUE_RULE_VERSION}{TICKET_RULE_VERSION}-"


def _rule_and_model(model_build_id: int) -> str:
    return f"{_RULE}m{model_build_id}-"


def value_calc_version(
    model_build_id: int, firms: tuple[int, ...], previous_active_build_id: int
) -> str:
    """`k2v1t1-m<모형 build>-f<대상 업체 집합·직전 활성 build sha256 앞 8자리>`. `mart.build.calc_version`(32자) 안에 들어간다."""
    firm_text = ",".join(str(firm) for firm in sorted(set(firms)))
    digest = hashlib.sha256(
        f"{firm_text}|{previous_active_build_id}".encode()
    ).hexdigest()[:8]
    return f"{_rule_and_model(model_build_id)}f{digest}"


def can_carry_from(active: ActiveValueBuild) -> bool:
    """활성 값 build의 줄을 옮겨 적어도 되는가. 규칙이 같을 때만이고 모형은 달라도 된다(ADR 0148 결정 2)."""
    return active.calc_version.startswith(_RULE)


def is_same_value_build(
    active: ActiveValueBuild | None,
    *,
    source_release_id: Any,
    publication_id: Any,
    model_build_id: int,
    firms: tuple[int, ...],
) -> bool:
    """지금 활성 값 build가 같은 발행·같은 규칙·같은 모형·같은 대상 업체로 만든 것인가."""
    if active is None:
        return False
    return (
        active.source_release_id == source_release_id
        and active.publication_id == publication_id
        and active.calc_version.startswith(_rule_and_model(model_build_id))
        and active.target_firms == tuple(sorted(set(firms)))
    )


def model_weights(model: ActiveModel) -> AttentionWeights:
    """저장된 바이트가 그 줄이 말하는 모형인지 확인하고 읽는다. 다르면 값을 내지 않고 멈춘다."""
    if model.weights_format != WEIGHTS_FORMAT:
        raise ModelFormatError(f"모르는 가중치 형식이다: {model.weights_format}")
    if weights_sha256(model.weights) != model.model_sha256:
        raise ModelFormatError(
            f"모형 build {model.build_id}의 가중치 sha256이 저장된 값과 다르다"
        )
    return load_weights(model.weights)


class LearnedPickComputeError(RuntimeError):
    """계산 결과가 값으로 낼 수 없는 꼴이다(유한하지 않은 곡선). 추측으로 메우지 않고 멈춘다."""


@dataclass(frozen=True, slots=True)
class ComputedValues:
    rows: tuple[LearnedPickValueRow, ...]
    firms_below_memory_minimum: tuple[int, ...]
    # 대상 업체 전부의 결과다. 값을 만든 업체와 건너뛴 업체가 함께 들어 있다.
    firm_outcomes: tuple[LearnedPickValueFirmRow, ...]
    carried_count: int
    target_count: int
    narrow_margin_count: int
    smallest_margin: float | None


def _value_row(
    firm: int, result: LearnedPickTickets, *, model_build_id: int, build_id: int
) -> LearnedPickValueRow:
    pick = result.pick
    if not (math.isfinite(pick.seat_value) and math.isfinite(pick.margin)):
        # NaN 곡선은 argmax가 첫 칸을 고르고 numeric 검사도 지나간다. 값을 내지 않고 build를 실패로 남긴다.
        raise LearnedPickComputeError(
            f"업체 {firm} 공고 {pick.attempt_id}의 곡선이 유한하지 않다"
        )
    return LearnedPickValueRow(
        supplier_party_id=firm,
        auction_attempt_id=pick.attempt_id,
        auction_revision_id=pick.revision_id,
        multiple_ten_thousandths=pick.multiple,
        # numeric(12,6)이다. 근사값이라 응답에 싣지 않고 대조·복기에만 쓴다(결정 8).
        expected_position_wins=Decimal(f"{pick.seat_value:.6f}"),
        memory_round_count=pick.memory_rounds,
        model_build_id=model_build_id,
        ticket_multiples=result.multiples,
        computed_in_build_id=build_id,
    )


def compute_values(
    market: PastMarket,
    targets: Sequence[TargetNotice],
    *,
    award_month_index: int,
    weights: AttentionWeights,
    firms: tuple[int, ...],
    model_build_id: int,
    build_id: int,
    carried: CarriedValues,
) -> ComputedValues:
    """업체마다 그 업체가 값을 받을 대상 공고 전부의 줄을 낸다. `carried`에 있는 (업체, 공고)는 그 줄을 쓰고 나머지만 계산해 `build_id`가 계산했다고 적는다.

    지금 기억이 모자란 업체는 새로 계산하지 못하므로 `carried`에 있는 줄만 낸다.
    """
    engine = LearnedPickEngine(market, award_month_index, weights)
    rows: list[LearnedPickValueRow] = []
    below: list[int] = []
    margins: list[float] = []
    for firm in firms:
        mine = [target.auction for target in targets if firm in target.firms]
        # 계산할 공고가 없어도 부른다. 기억이 모자란 업체인지는 늘 지금의 지난 시장으로 정한다.
        results = engine.pick_with_tickets(
            firm, [t for t in mine if (firm, t.attempt_id) not in carried]
        )
        if results is None:
            below.append(firm)
            rows.extend(
                carried[firm, target.attempt_id]
                for target in mine
                if (firm, target.attempt_id) in carried
            )
            continue
        fresh = {
            result.pick.attempt_id: _value_row(
                firm, result, model_build_id=model_build_id, build_id=build_id
            )
            for result in results
        }
        margins.extend(result.pick.margin for result in results)
        rows.extend(
            fresh[target.attempt_id]
            if target.attempt_id in fresh
            else carried[firm, target.attempt_id]
            for target in mine
        )
    skipped = set(below)
    return ComputedValues(
        rows=tuple(rows),
        firms_below_memory_minimum=tuple(below),
        firm_outcomes=tuple(
            LearnedPickValueFirmRow(
                supplier_party_id=firm,
                outcome="below-memory-minimum" if firm in skipped else "computed",
            )
            for firm in firms
        ),
        # 옮긴 줄은 `margins`에 없다.
        carried_count=len(rows) - len(margins),
        target_count=len(targets),
        narrow_margin_count=sum(1 for margin in margins if margin < NARROW_MARGIN),
        smallest_margin=min(margins) if margins else None,
    )


def build_learned_pick_values(
    connection: Any,
    store: PsycopgLearnedPickStore,
    *,
    as_of: datetime,
    built_at: datetime,
    build_sha: str,
    only_if_waiting: bool = False,
    failure_category: str = "CONFIGURATION",
) -> LearnedPickValuesResult:
    targets = read_value_targets(connection)
    firms = targets.target_firms
    if targets.model is None:
        return _skipped("no-active-model", enabled_firms=len(firms))
    if not firms:
        return _skipped("no-target-firm")
    active = store.read_active_value_build()
    waiting = has_waiting_values(
        connection,
        active,
        firms,
        as_of=as_of,
        carryable=active is not None and can_carry_from(active),
    )
    if only_if_waiting and not waiting:
        return _skipped("nothing-waiting", enabled_firms=len(firms))
    latest = read_history_schedule(connection).latest
    if latest is None:
        return _skipped("no-publication", enabled_firms=len(firms))
    model = targets.model
    weights = model_weights(model)
    if not waiting and active is not None and is_same_value_build(
        active,
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        model_build_id=model.build_id,
        firms=firms,
    ):
        return _already_active(active.build_id, model, len(firms))
    plan = LearnedPickBuildPlan(
        mart_name="learned_pick_value",
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=value_calc_version(
            model.build_id, firms, active.build_id if active is not None else 0
        ),
        builder_version=build_sha,
        as_of=as_of,
        started_at=built_at,
        computed_at=built_at,
    )
    opened = store.open_build(plan)
    if opened.status == "active":
        # 같은 키의 build가 이미 공개 중이다. 키에 직전 활성 build가 실려 있어 보통은 위에서 걸러지지만, 그 사이 다른 실행이 올렸으면 여기다.
        return _already_active(opened.build_id, model, len(firms), opened.row_count)
    read_seconds = compute_seconds = 0.0
    past_rounds = past_bids = 0
    computed: ComputedValues | None = None
    try:
        row_count = opened.row_count or 0
        if opened.status == "building":
            started = time.monotonic()
            inputs = read_value_inputs(
                connection,
                as_of=as_of,
                award_month_index=model.award_month_index,
                # 기억 공고(직전 석 달)의 시장 특징이 다시 그 앞 석 달을 읽으므로 여섯 달이다.
                window_months=2 * WINDOW_MONTHS,
            )
            carried = (
                read_carried_values(
                    connection,
                    active.build_id,
                    [target.auction for target in inputs.targets],
                )
                if active is not None and can_carry_from(active)
                else {}
            )
            read_seconds = time.monotonic() - started
            past_rounds = len(inputs.past.rounds)
            past_bids = len(inputs.past.bids.attempt_id)
            started = time.monotonic()
            computed = compute_values(
                PastMarket(inputs.past.rounds, inputs.past.bids),
                inputs.targets,
                award_month_index=model.award_month_index,
                weights=weights,
                firms=firms,
                model_build_id=model.build_id,
                build_id=opened.build_id,
                carried=carried,
            )
            compute_seconds = time.monotonic() - started
            row_count = store.fill_values(
                opened.build_id, computed.rows, computed.firm_outcomes
            )
            store.verify_build(
                plan,
                opened.build_id,
                row_count,
                firm_count=len(computed.firm_outcomes),
            )
        store.activate_build(plan, opened.build_id)
    except Exception:
        store.fail_build(opened.build_id, failure_category)
        raise
    return LearnedPickValuesResult(
        status="active",
        reason=None,
        build_id=opened.build_id,
        model_build_id=model.build_id,
        award_month=month_name_of(model.award_month_index),
        row_count=row_count,
        carried_count=computed.carried_count if computed else 0,
        enabled_firms=len(firms),
        firms_below_memory_minimum=computed.firms_below_memory_minimum
        if computed
        else (),
        target_count=computed.target_count if computed else 0,
        past_round_count=past_rounds,
        past_bid_count=past_bids,
        narrow_margin_count=computed.narrow_margin_count if computed else 0,
        smallest_margin=computed.smallest_margin if computed else None,
        read_seconds=read_seconds,
        compute_seconds=compute_seconds,
    )
