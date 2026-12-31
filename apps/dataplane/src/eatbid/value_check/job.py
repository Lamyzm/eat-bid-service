"""모듈 책임: 성적을 매길 업체 하나를 집어 지난 12·24·36달 × (B0, K2, V6)를 재생하고, 앞 성적 build의 다른 업체 줄과 함께 새 성적 build로 올린다.

한 회차의 흐름(ADR 0090 결정 6·8):

1. 성적 대상 업체(운영자 확인 대상 + 값 받는 등록 업체, ADR 0123)와 활성 성적을 읽어 할 일을 정한다(`pending.pending_work`). 성적이 없거나
   끝 달이 지난 달보다 앞선 업체가 계산 대상이다 — 달이 넘어가면 업체마다 한 번씩 다시 계산된다. 할 일이 없으면 아무것도 쓰지 않고 끝난다.
   5분마다 도는 예약이라 대부분의 회차가 여기서 끝난다.
2. build를 열 때 새로 계산할 대상의 기록 줄을 함께 넣는다. 운영 화면은 이 줄로 "계산 중"을 안다.
3. 재생 기간을 12달 덩이로 끊고(#1041), 덩이마다 지난 공고를 한 스냅숏에서 18달 읽는다. 재생 달 M의 K2 기억은 M−3~M−1, 그 기억
   공고의 시장 특징은 다시 그 앞 석 달을 읽으므로 덩이의 가장 이른 재생 달보다 여섯 달 앞까지 있어야 한다. 특징 계산은 달 M보다 앞선
   달만 보므로 한 시장으로 열두 달을 재생해도 미래가 새지 않는다(`learned_pick/features.py`). 덩이를 나누는 까닭은 메모리다 — 시장을
   한 번에 42달 읽으면 재생 단계 한도(3Gi)를 넘을 수 있고, 덩이마다 같은 창이면 기간이 길어도 최대 메모리는 지금과 같다.
4. 달마다 업체가 실제로 낸 하한 90% 공고를 B0(지금 서버 계산식), V6(서버와 같은 실험실 동결본), 그 달의 K2 보관 모형으로 다시 굴리고, 업체 실제 값의 같은 숫자를 함께 낸다.
   값을 낸 모델은 공고마다의 배수·재생 낙찰·표본 안 여부도 함께 낸다(`mart.value_model_score_round`, ADR 0128) — 화면의 `eatbid 값이었다면`이 읽는다.
   K2 공고 줄에는 값 목록도 싣는다(ADR 0148 결정 9). 넣을 공고의 값 작업과 같은 함수로 만들고, 달 M의 투찰과 결과는 쓰지 않는다.
5. 채움·검증·활성화. 도중에 실패하면 build를 원인 분류와 함께 `failed`로 남긴다. 다시 할지는 다음 회차가 그 분류로 정한다(`pending.py`) —
   DB 일시 오류만 정한 횟수까지 다시 계산하고, 계산 오류는 달이 넘어가거나 운영자가 빼고 다시 넣을 때까지 다시 집지 않는다.

`calc_version`은 (규칙 판, 새로 계산할 대상, 옮길 대상, 뺄 대상, 직전 활성 build, 그 뒤에 실패한 build)의 지문이다. 직전 활성 build를 싣는
까닭은 값 build와 같다 — 같은 대상 묶음으로 돌아왔을 때 이미 물린 build의 키와 겹치지 않게 하려는 것이다. 실패한 build를 싣는 까닭도 같다:
`mart.build`에는 `failed → building` 전이가 없어, 같은 일을 다시 하려면 키가 달라야 한다(#1308).
"""

from __future__ import annotations

import hashlib
import math
import time
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from zoneinfo import ZoneInfo

from eatbid.failures.categories import (
    CONFIGURATION,
    TRANSIENT_NETWORK,
    is_transient_database_error,
)
from eatbid.learned_pick.engine import LearnedPickEngine
from eatbid.learned_pick.grid import WINDOW_MONTHS
from eatbid.learned_pick.market import AuctionInput, PastMarket, month_name_of
from eatbid.learned_pick.model import (
    AttentionWeights,
    ModelFormatError,
    load_weights,
    weights_sha256,
)
from eatbid.learned_pick.reader import read_value_inputs
from eatbid.learned_pick.values_job import VALUE_RULE_VERSION, WEIGHTS_FORMAT
from eatbid.mart.history_schedule import read_history_schedule
from eatbid.value_check.pending import PendingWork, pending_work
from eatbid.value_check.reader import (
    ArchivedModel,
    read_check_state,
    read_models,
    read_revision_prices,
)
from eatbid.value_check.replay import (
    REPLAY_RULE_VERSION,
    ActualScore,
    ComparisonScore,
    ReplayRound,
    actual_score,
    b0_pick,
    compare,
    outcome_of,
    replay_rounds,
)
from eatbid.value_check.results import ValueCheckReplayResult
from eatbid.value_check.segment import V6_MODEL_VERSION, v6_pick
from eatbid.value_check.store import (
    ComputeTarget,
    PsycopgValueCheckStore,
    RoundRow,
    ScoreBuildPlan,
    ScoreRow,
)

# 서버 B0 계산식의 판(`market-position-pick.ts`의 version)이다. 서버 계산식이 바뀌면 같이 바꾸고 대조 시험(`b0-parity.json`)을 다시 만든다.
B0_MODEL_VERSION = "b0-2026-10-10"
REPLAY_MONTHS = 12
# 한 번에 읽고 재생하는 달 수다. 기간이 이보다 길면 이 크기로 끊는다.
CHUNK_MONTHS = 12
# 덩이의 가장 이른 재생 달의 K2 기억(석 달)과 그 기억의 시장 특징(석 달)까지 읽는다.
READ_WINDOW_MONTHS = CHUNK_MONTHS + 2 * WINDOW_MONTHS
_KST = ZoneInfo("Asia/Seoul")
# 모델 구조·상수를 고른 실험실 개발 달의 끝(2026-04)이다. 확인 달 2026-05~11은 봉인 채점이었다(ADR 0076 Context, ADR 0122). 이 달까지의
# 재생은 그 모델을 고를 때 본 달이라 표본 안이다(ADR 0128). B0는 고른 달이 없는 기준 규칙이라 늘 표본 밖이다. K2 달 보관 모형은 그 달
# 앞(M−2)까지만 학습했으므로 학습 기간이 그 달에 닿지 않는다.
DEVELOPMENT_THROUGH_MONTH: dict[str, int] = {"k2": 2026 * 12 + 3, "v6": 2026 * 12 + 3}


class ValueCheckComputeError(RuntimeError):
    """재생 결과가 성적으로 낼 수 없는 꼴이다(유한하지 않은 곡선·숫자). 추측으로 메우지 않고 멈춘다."""


def kst_month_index(at: datetime) -> int:
    local = at.astimezone(_KST)
    return local.year * 12 + local.month - 1


def replay_month_range(as_of: datetime, months: int = REPLAY_MONTHS) -> tuple[int, int]:
    """지난 `months`달(재생 기준 시각이 든 KST 달은 빼고, 끝난 달만)이다."""
    last = kst_month_index(as_of) - 1
    return last - months + 1, last


def month_chunks(first: int, last: int) -> list[tuple[int, int]]:
    """[first, last]를 끝에서부터 `CHUNK_MONTHS`달씩 끊어 이른 덩이부터 낸다. 맨 앞 덩이만 짧을 수 있다."""
    chunks: list[tuple[int, int]] = []
    end = last
    while end >= first:
        start = max(first, end - CHUNK_MONTHS + 1)
        chunks.append((start, end))
        end = start - 1
    return list(reversed(chunks))


def month_first_day(month_index: int) -> date:
    return date(month_index // 12, month_index % 12 + 1, 1)


def score_calc_version(
    compute: int | None,
    keep: Sequence[int],
    dropped: Sequence[int],
    previous_active_build_id: int,
    first_month: int,
    last_failed_build_id: int | None = None,
) -> str:
    """`<재생 규칙 판>-<지문 16자>`. `mart.build.calc_version`(32자) 안에 든다. 재생 달이 바뀌면(달이 넘어가면) 같은 대상이라도 다른 키다.
    직전 활성 build 뒤에 실패한 build가 없으면 지문은 그 번호를 싣기 전과 같다."""
    parts = [
        "" if compute is None else str(compute),
        ",".join(str(t) for t in sorted(keep)),
        ",".join(str(t) for t in sorted(dropped)),
        str(previous_active_build_id),
        str(first_month),
    ]
    if last_failed_build_id is not None:
        parts.append(f"after-failed-{last_failed_build_id}")
    text = "|".join(parts)
    return f"{REPLAY_RULE_VERSION}-{hashlib.sha256(text.encode()).hexdigest()[:16]}"


@dataclass(frozen=True, slots=True)
class ReplayModel:
    """개찰 달 하나의 K2 모형이다. 모형 판은 규칙 판과 가중치 지문으로 적는다 — build 번호는 다시 올리면 바뀐다."""

    weights: AttentionWeights
    version: str


def replay_model_of(model: ArchivedModel) -> ReplayModel:
    """저장된 바이트가 그 줄이 말하는 모형인지 확인하고 읽는다. 다르면 성적을 내지 않고 멈춘다."""
    if model.weights_format != WEIGHTS_FORMAT:
        raise ModelFormatError(f"모르는 가중치 형식이다: {model.weights_format}")
    if weights_sha256(model.weights) != model.model_sha256:
        raise ModelFormatError(
            f"모형 build {model.build_id}의 가중치 sha256이 저장된 값과 다르다"
        )
    return ReplayModel(
        weights=load_weights(model.weights),
        version=f"{VALUE_RULE_VERSION}-{model.model_sha256[:12]}",
    )


def _wins(value: float) -> Decimal:
    if not math.isfinite(value):
        raise ValueCheckComputeError("기대 낙찰이 유한하지 않다")
    return Decimal(f"{value:.6f}")


_CENT = Decimal("0.01")


def _won(value: Decimal) -> Decimal:
    if not value.is_finite():
        raise ValueCheckComputeError("금액이 유한하지 않다")
    # numeric(20,2) 자리로 고정한다. 반올림은 PostgreSQL numeric과 같은 사사오입이다.
    return value.quantize(_CENT, rounding=ROUND_HALF_UP)


def _row(
    month: int,
    model_id: Any,
    version: str | None,
    actual: ActualScore,
    score: ComparisonScore | None,
    outcome: Any,
) -> ScoreRow:
    return ScoreRow(
        award_month=month_first_day(month),
        model_id=model_id,
        model_version=version,
        outcome=outcome,
        auction_count=actual.auction_count,
        expected_wins=None if score is None else _wins(score.expected_wins),
        replay_wins=None if score is None else score.replay_wins,
        expected_amount=None if score is None else _won(score.expected_amount),
        replay_amount=None if score is None else _won(score.replay_amount),
        actual_expected_wins=_wins(actual.expected_wins),
        actual_replay_wins=actual.replay_wins,
        actual_expected_amount=_won(actual.expected_amount),
        actual_replay_amount=_won(actual.replay_amount),
        wins_difference_low=None if score is None else _wins(score.wins_difference_low),
        wins_difference_high=None
        if score is None
        else _wins(score.wins_difference_high),
        amount_difference_low=None
        if score is None
        else _won(score.amount_difference_low),
        amount_difference_high=None
        if score is None
        else _won(score.amount_difference_high),
    )


def in_sample(model_id: str, month: int) -> bool:
    """그 달 재생이 모델을 고를 때 본 달인가(모듈 상수 `DEVELOPMENT_THROUGH_MONTH`)."""
    through = DEVELOPMENT_THROUGH_MONTH.get(model_id)
    return through is not None and month <= through


@dataclass(frozen=True, slots=True)
class FirmScore:
    """업체 하나의 달 성적 줄과 그 줄을 만든 공고마다의 재생 값이다. 둘은 같은 계산의 두 모습이다(ADR 0128)."""

    rows: list[ScoreRow]
    rounds: list[RoundRow]


def _round_rows(
    month: int,
    model_id: Any,
    rounds: Sequence[ReplayRound],
    multiples: Sequence[int],
    revisions: Mapping[int, int],
    tickets: Sequence[tuple[int, ...]] | None = None,
) -> list[RoundRow]:
    """모델 값 하나하나를 달 성적과 같은 판정(eaT 올림 금액, #1061)으로 다시 굴린 공고 줄이다. 값 목록(`tickets`)은 K2만 낸다."""
    sample = in_sample(str(model_id), month)
    lists = [None] * len(rounds) if tickets is None else tickets
    return [
        RoundRow(
            auction_attempt_id=round_.attempt_id,
            auction_revision_id=revisions[round_.attempt_id],
            award_month=month_first_day(month),
            model_id=model_id,
            multiple_ten_thousandths=int(multiple),
            replay_awarded=outcome_of(round_, multiple / 10000, eat_amount=True).won,
            in_sample=sample,
            ticket_multiples=ticket_multiples,
        )
        for round_, multiple, ticket_multiples in zip(
            rounds, multiples, lists, strict=True
        )
    ]


def score_firm(
    market: PastMarket,
    firm: int,
    months: Sequence[int],
    models: Mapping[int, ReplayModel],
    auctions: Mapping[int, AuctionInput],
    planned_ratios: Mapping[int, Decimal],
    base_amounts: Mapping[int, Decimal],
) -> FirmScore:
    """달마다 B0·V6·K2 세 줄과, 값을 낸 모델의 공고 줄을 낸다. 공고 사전은 공고 번호로 찾는다."""
    rows: list[ScoreRow] = []
    round_rows: list[RoundRow] = []
    attempt_column = market.int_column("attempt_id")
    revision_column = market.int_column("revision_id")
    for month in months:
        cells = market.firm_rounds(firm, [month])
        revisions = {
            int(attempt_column[cell]): int(revision_column[cell])
            for cell in cells.tolist()
        }
        rounds: list[ReplayRound] = replay_rounds(
            market, firm, cells, dict(planned_ratios), dict(base_amounts)
        )
        actual = actual_score(rounds)
        b0 = b0_pick(market, firm, month)
        if b0 is None:
            rows.append(
                _row(
                    month, "b0", B0_MODEL_VERSION, actual, None, "below-memory-minimum"
                )
            )
        else:
            score = compare(rounds, [b0 / 10000] * len(rounds))
            rows.append(_row(month, "b0", B0_MODEL_VERSION, actual, score, "computed"))
            round_rows.extend(
                _round_rows(month, "b0", rounds, [b0] * len(rounds), revisions)
            )
        v6 = v6_pick(market, firm, month, cells.tolist())
        if v6 is None:
            rows.append(
                _row(
                    month, "v6", V6_MODEL_VERSION, actual, None, "below-memory-minimum"
                )
            )
        else:
            score = compare(rounds, [multiple / 10000 for multiple in v6])
            rows.append(_row(month, "v6", V6_MODEL_VERSION, actual, score, "computed"))
            round_rows.extend(_round_rows(month, "v6", rounds, v6, revisions))
        model = models.get(month)
        if model is None:
            rows.append(_row(month, "k2", None, actual, None, "no-model"))
            continue
        engine = LearnedPickEngine(market, month, model.weights)
        results = engine.pick_with_tickets(
            firm, [auctions[r.attempt_id] for r in rounds]
        )
        if results is None:
            rows.append(
                _row(month, "k2", model.version, actual, None, "below-memory-minimum")
            )
            continue
        picks = [result.pick for result in results]
        for pick in picks:
            if not math.isfinite(pick.seat_value):
                raise ValueCheckComputeError(
                    f"업체 {firm} 공고 {pick.attempt_id}의 K2 곡선이 유한하지 않다"
                )
        score = compare(rounds, [pick.multiple / 10000 for pick in picks])
        rows.append(_row(month, "k2", model.version, actual, score, "computed"))
        round_rows.extend(
            _round_rows(
                month,
                "k2",
                rounds,
                [pick.multiple for pick in picks],
                revisions,
                [result.multiples for result in results],
            )
        )
    return FirmScore(rows=rows, rounds=round_rows)


@dataclass(frozen=True, slots=True)
class _Chunk:
    market: PastMarket
    models: Mapping[int, ArchivedModel]
    auctions: Mapping[int, AuctionInput]
    planned: Mapping[int, Decimal]
    bases: Mapping[int, Decimal]


def _read_chunk(
    connection: Any, as_of: datetime, firm: int, first: int, last: int
) -> _Chunk:
    """덩이 하나의 재생 재료를 읽는다. 시장은 덩이 끝 다음 달을 기준으로 18달이다 — 앞 덩이의 시장은 이 함수가 끝나면 놓는다."""
    inputs = read_value_inputs(
        connection,
        as_of=as_of,
        award_month_index=last + 1,
        window_months=READ_WINDOW_MONTHS,
    )
    market = PastMarket(inputs.past.rounds, inputs.past.bids)
    cells = market.firm_rounds(firm, list(range(first, last + 1)))
    revisions = market.int_column("revision_id")[cells].tolist()
    attempts = market.int_column("attempt_id")[cells].tolist()
    prices = read_revision_prices(connection, revisions)
    return _Chunk(
        market=market,
        models=read_models(connection, first, last),
        auctions={auction.attempt_id: auction for auction in inputs.past.rounds},
        planned={
            a: prices[r].planned_ratio for a, r in zip(attempts, revisions, strict=True)
        },
        bases={
            a: prices[r].base_amount for a, r in zip(attempts, revisions, strict=True)
        },
    )


def _skipped(reason: str, waiting: int, work: PendingWork) -> ValueCheckReplayResult:
    return ValueCheckReplayResult(
        status="skipped",
        reason=reason,
        build_id=None,
        supplier_party_id=None,
        from_month=None,
        to_month=None,
        row_count=0,
        kept_targets=len(work.keep),
        dropped_targets=len(work.dropped),
        waiting_targets=waiting,
        read_seconds=0.0,
        compute_seconds=0.0,
    )


def run_value_check_replay(
    connection: Any,
    store: PsycopgValueCheckStore,
    *,
    as_of: datetime,
    built_at: datetime,
    build_sha: str,
) -> ValueCheckReplayResult:
    _, last = replay_month_range(as_of)
    state = read_check_state(connection)
    work = pending_work(state, month_first_day(last))
    first, _ = replay_month_range(
        as_of, REPLAY_MONTHS if work.compute is None else work.compute.months
    )
    current = {
        row.supplier_party_id
        for row in state.active_rows
        if row.to_month >= month_first_day(last)
    }
    waiting = sum(
        1 for target in state.targets if target.supplier_party_id not in current
    )
    if work.is_empty:
        return _skipped("drop-failed" if work.dropped else "no-pending", waiting, work)
    latest = read_history_schedule(connection).latest
    if latest is None:
        return _skipped("no-publication", waiting, work)
    keep_ids = [row.supplier_party_id for row in work.keep]
    plan = ScoreBuildPlan(
        source_release_id=latest.source_release_id,
        publication_id=latest.publication_id,
        calc_version=score_calc_version(
            None if work.compute is None else work.compute.supplier_party_id,
            keep_ids,
            work.dropped,
            state.active_build_id or 0,
            first,
            state.last_failed_build_id,
        ),
        builder_version=build_sha,
        as_of=as_of,
        started_at=built_at,
        computed_at=built_at,
    )
    compute = (
        None
        if work.compute is None
        else ComputeTarget(
            supplier_party_id=work.compute.supplier_party_id,
            from_month=month_first_day(first),
            to_month=month_first_day(last),
        )
    )
    opened = store.open_build(plan, compute)
    if opened.status == "active":
        return _skipped("already-active", waiting, work)
    read_seconds = compute_seconds = 0.0
    row_count = opened.row_count or 0
    target_count = len(keep_ids) + (0 if compute is None else 1)
    try:
        if opened.status == "building":
            rows: list[ScoreRow] = []
            round_rows: list[RoundRow] = []
            if compute is not None:
                firm = compute.supplier_party_id
                for chunk_first, chunk_last in month_chunks(first, last):
                    started = time.monotonic()
                    chunk = _read_chunk(
                        connection, as_of, firm, chunk_first, chunk_last
                    )
                    read_seconds += time.monotonic() - started
                    started = time.monotonic()
                    scored = score_firm(
                        chunk.market,
                        firm,
                        list(range(chunk_first, chunk_last + 1)),
                        {m: replay_model_of(a) for m, a in chunk.models.items()},
                        chunk.auctions,
                        chunk.planned,
                        chunk.bases,
                    )
                    rows.extend(scored.rows)
                    round_rows.extend(scored.rounds)
                    compute_seconds += time.monotonic() - started
                    # 다음 덩이를 읽기 전에 이 덩이의 시장을 놓는다. 둘을 함께 쥐면 최대 메모리가 두 배가 된다.
                    del chunk
            row_count = store.fill(
                plan,
                opened.build_id,
                previous_build_id=state.active_build_id,
                keep=keep_ids,
                compute=compute,
                rows=rows,
                rounds=round_rows,
                read_seconds=read_seconds,
                compute_seconds=compute_seconds,
            )
            store.verify_build(plan, opened.build_id, row_count, target_count)
        store.activate_build(plan, opened.build_id)
    except Exception as error:
        store.fail_build(
            opened.build_id,
            TRANSIENT_NETWORK if is_transient_database_error(error) else CONFIGURATION,
        )
        raise
    return ValueCheckReplayResult(
        status="active",
        reason=None,
        build_id=opened.build_id,
        supplier_party_id=None if compute is None else compute.supplier_party_id,
        from_month=month_name_of(first),
        to_month=month_name_of(last),
        row_count=row_count,
        kept_targets=len(keep_ids),
        dropped_targets=len(work.dropped),
        waiting_targets=waiting,
        read_seconds=read_seconds,
        compute_seconds=compute_seconds,
    )
