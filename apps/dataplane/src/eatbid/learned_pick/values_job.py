"""모듈 책임: 활성 모형과 켜진 업체로 마감 전 하한 90% 공고의 학습 맞춤 값을 계산해 값 build 하나로 쓰고 원자적으로 활성화한다.

멱등 키는 (입력 발행, 모형 build, 켜진 업체 집합)이다(ADR 0076 결정 4). 발행은 그 시각까지 발행된 마지막 것이고 `calc_version`이
모형 build와 업체 집합·스위치 변경 세대의 지문을 싣는다. 세대를 함께 싣는 까닭은 켰다 끈 뒤 같은 집합으로 돌아와도 이미 물린
build의 키와 겹치지 않게 하려는 것이다. 새 발행이 없고 스위치·모형도 그대로면 아무것도 쓰지 않고 성공한다.

값을 만들지 않고 성공하는 경우가 셋 있다: 활성 모형이 없다, 켜진 업체가 없다, 발행이 하나도 없다. 셋 다 "할 일이 없음"이고 실패가
아니다 — 서버는 활성 값 build가 없으면 지금 계산식으로 물러서고 그 까닭을 응답에 싣는다(결정 6).
"""

from __future__ import annotations

import hashlib
import math
import time
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from eatbid.learned_pick.engine import LearnedPickEngine
from eatbid.learned_pick.grid import WINDOW_MONTHS
from eatbid.learned_pick.market import PastMarket, month_name_of
from eatbid.learned_pick.model import (
    AttentionWeights,
    ModelFormatError,
    load_weights,
    weights_sha256,
)
from eatbid.learned_pick.reader import ActiveModel, read_switches, read_value_inputs
from eatbid.learned_pick.results import LearnedPickValuesResult
from eatbid.learned_pick.store import (
    LearnedPickBuildPlan,
    LearnedPickValueRow,
    PsycopgLearnedPickStore,
)
from eatbid.mart.history_schedule import read_history_schedule

# 값 계산 규칙의 판이다. 특징·곡선·고르기 코드를 바꾸면 올린다 — 같은 발행·같은 모형이라도 새 규칙의 build가 새로 만들어진다.
VALUE_RULE_VERSION = "k2v1"
WEIGHTS_FORMAT = "npz-v1"
# 1·2등 칸 차이가 이보다 작으면 다른 기계의 실수 연산에서 다른 칸이 나올 수 있다고 보고 세어 둔다(값은 그대로 낸다).
NARROW_MARGIN = 1e-6


def skipped_values(reason: str) -> LearnedPickValuesResult:
    """계산하지 않고 끝난 회차의 결과다. 자물쇠를 다른 실행이 쥔 회차(`lock-busy`)처럼 호출부가 건너뛸 때 쓴다."""
    return _skipped(reason)


def _skipped(reason: str, *, enabled_firms: int = 0) -> LearnedPickValuesResult:
    return LearnedPickValuesResult(
        status="skipped",
        reason=reason,
        build_id=None,
        model_build_id=None,
        award_month=None,
        row_count=0,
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


def value_calc_version(
    model_build_id: int, firms: tuple[int, ...], switch_generation: str
) -> str:
    """`k2v1-m<모형 build>-f<업체 집합·스위치 세대 sha256 앞 8자리>`. `mart.build.calc_version`(32자) 안에 들어간다."""
    firm_text = ",".join(str(firm) for firm in sorted(set(firms)))
    digest = hashlib.sha256(f"{firm_text}|{switch_generation}".encode()).hexdigest()[:8]
    return f"{VALUE_RULE_VERSION}-m{model_build_id}-f{digest}"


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
    target_count: int
    narrow_margin_count: int
    smallest_margin: float | None


def compute_values(
    market: PastMarket,
    targets: Any,
    *,
    award_month_index: int,
    weights: AttentionWeights,
    firms: tuple[int, ...],
    model_build_id: int,
) -> ComputedValues:
    engine = LearnedPickEngine(market, award_month_index, weights)
    rows: list[LearnedPickValueRow] = []
    below: list[int] = []
    margins: list[float] = []
    for firm in firms:
        picks = engine.pick(firm, targets)
        if picks is None:
            below.append(firm)
            continue
        for pick in picks:
            if not (math.isfinite(pick.seat_value) and math.isfinite(pick.margin)):
                # NaN 곡선은 argmax가 첫 칸을 고르고 numeric 검사도 지나간다. 값을 내지 않고 build를 실패로 남긴다.
                raise LearnedPickComputeError(
                    f"업체 {firm} 공고 {pick.attempt_id}의 곡선이 유한하지 않다"
                )
            margins.append(pick.margin)
            rows.append(
                LearnedPickValueRow(
                    supplier_party_id=firm,
                    auction_attempt_id=pick.attempt_id,
                    auction_revision_id=pick.revision_id,
                    multiple_ten_thousandths=pick.multiple,
                    # numeric(12,6)이다. 근사값이라 응답에 싣지 않고 대조·복기에만 쓴다(결정 8).
                    expected_position_wins=Decimal(f"{pick.seat_value:.6f}"),
                    memory_round_count=pick.memory_rounds,
                    model_build_id=model_build_id,
                )
            )
    return ComputedValues(
        rows=tuple(rows),
        firms_below_memory_minimum=tuple(below),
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
    failure_category: str = "CONFIGURATION",
) -> LearnedPickValuesResult:
    switches = read_switches(connection)
    if switches.model is None:
        return _skipped("no-active-model", enabled_firms=len(switches.enabled_firms))
    if not switches.enabled_firms:
        return _skipped("no-enabled-firm")
    latest = read_history_schedule(connection).latest
    if latest is None:
        return _skipped("no-publication", enabled_firms=len(switches.enabled_firms))
    model = switches.model
    weights = model_weights(model)
    firms = switches.enabled_firms
    plan = LearnedPickBuildPlan(
        mart_name="learned_pick_value",
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=value_calc_version(
            model.build_id, firms, switches.switch_generation
        ),
        builder_version=build_sha,
        as_of=as_of,
        started_at=built_at,
        computed_at=built_at,
    )
    opened = store.open_build(plan)
    if opened.status == "active":
        # 같은 발행·같은 모형·같은 업체 집합의 값이 이미 공개 중이다.
        return LearnedPickValuesResult(
            status="active",
            reason="already-active",
            build_id=opened.build_id,
            model_build_id=model.build_id,
            award_month=month_name_of(model.award_month_index),
            row_count=opened.row_count or 0,
            enabled_firms=len(firms),
            firms_below_memory_minimum=(),
            target_count=0,
            past_round_count=0,
            past_bid_count=0,
            narrow_margin_count=0,
            smallest_margin=None,
            read_seconds=0.0,
            compute_seconds=0.0,
        )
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
            )
            compute_seconds = time.monotonic() - started
            row_count = store.fill_values(opened.build_id, computed.rows)
            store.verify_build(plan, opened.build_id, row_count)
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
