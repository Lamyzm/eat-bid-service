from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from hypothesis import given
from hypothesis import strategies as st

from eatbid.generated.ingestion_v1 import InstantText
from eatbid.pipeline.refetch_policy import (
    POST_DEADLINE_REFETCH_INTERVAL,
    POST_DEADLINE_REFETCH_WINDOW,
    DetailSelection,
    ListSignal,
    RefetchBaseline,
    select_detail_refetch,
)
from eatbid.source.eat.models import BidListRow

BASELINE_ID = UUID("37000000-0000-0000-0000-000000000001")
BASELINE_AT = datetime(2026, 9, 7, 0, 0, tzinfo=UTC)
AS_OF = BASELINE_AT + timedelta(minutes=30)
DEADLINE = datetime(2026, 9, 14, 1, 0, tzinfo=UTC)
LAST_CHANGED = datetime(2026, 9, 2, 8, 59, 56, tzinfo=UTC)


def _행(
    bid_id: str,
    *,
    competitor_count: int = 3,
    status_name: str = "진행중",
    deadline_at: datetime = DEADLINE,
    last_changed_at: datetime = LAST_CHANGED,
) -> BidListRow:
    return BidListRow(
        external_bid_id=bid_id,
        competitor_count=competitor_count,
        status_name=status_name,
        deadline_at=InstantText(root=deadline_at.strftime("%Y-%m-%dT%H:%M:%SZ")),
        last_changed_at=InstantText(
            root=last_changed_at.strftime("%Y-%m-%dT%H:%M:%SZ")
        ),
    )


def _기준(*rows: BidListRow, observed_at: datetime = BASELINE_AT) -> RefetchBaseline:
    return RefetchBaseline(
        source_release_id=BASELINE_ID,
        observed_at=observed_at,
        signals={row.external_bid_id: ListSignal.from_row(row) for row in rows},
    )


def _선택(
    rows: tuple[BidListRow, ...],
    baseline: RefetchBaseline | None,
    *,
    as_of: datetime = AS_OF,
) -> DetailSelection:
    return select_detail_refetch(rows, mode="poll-open", baseline=baseline, as_of=as_of)


def test_기준과_네_신호가_모두_같으면_상세를_다시_부르지_않는다() -> None:
    row = _행("1")

    selection = _선택((row,), _기준(row))

    assert selection.external_bid_ids == ()
    assert selection.unchanged_count == 1
    assert selection.reason_counts() == {"unchanged": 1}
    assert selection.baseline_source_release_id == BASELINE_ID


@pytest.mark.parametrize(
    "competitor_count", [3, 4], ids=["투찰_수_그대로", "투찰_수도_바뀜"]
)
@pytest.mark.parametrize(
    "changed",
    [
        {"status_name": "입찰마감"},
        {"deadline_at": DEADLINE + timedelta(days=1)},
        {"last_changed_at": LAST_CHANGED + timedelta(hours=1)},
    ],
    ids=["ETN_BID_STT_NM", "BID_END_DT", "LAST_CHG_DT"],
)
def test_상태_마감_정정_중_하나라도_바뀌면_투찰_수와_상관없이_상세를_다시_부른다(
    changed: dict[str, object], competitor_count: int
) -> None:
    before = _행("1", competitor_count=3)
    after = _행("1", competitor_count=competitor_count, **changed)  # type: ignore[arg-type]

    selection = _선택((after,), _기준(before))

    assert selection.external_bid_ids == ("1",)
    assert selection.reasons == {"1": "signal-changed"}


@pytest.mark.parametrize("competitor_count", [2, 8], ids=["철회", "투찰"])
def test_마감_전에_투찰_수만_바뀐_공고의_상세는_부르지_않는다(competitor_count: int) -> None:
    # 마감 전 상세는 명단을 주지 않아 달라지는 값이 참여 수 하나이고, 그 수는 목록이 이미 준다(ADR 0136).
    before = _행("1", competitor_count=7)
    after = _행("1", competitor_count=competitor_count)
    baseline = _기준(before)

    just_before = _선택((after,), baseline, as_of=DEADLINE - timedelta(seconds=1))

    assert just_before.external_bid_ids == ()
    assert just_before.reason_counts() == {"unchanged": 1}


def test_마감_전에_건너뛴_투찰_수_변화는_마감이_지나는_회차에_부른다() -> None:
    before = _행("1", competitor_count=7)
    after = _행("1", competitor_count=9)
    skipped = _기준(before, observed_at=DEADLINE - timedelta(minutes=10))

    at_deadline = _선택((after,), skipped, as_of=DEADLINE)
    unchanged_since = _선택(
        (after,),
        _기준(after, observed_at=DEADLINE - timedelta(minutes=10)),
        as_of=DEADLINE,
    )

    assert at_deadline.reasons == {"1": "signal-changed"}
    # 앞 회차가 바뀐 투찰 수를 이미 보고 건너뛰었어도 마감 전이가 상세를 부른다.
    assert unchanged_since.reasons == {"1": "deadline-passed"}


def test_마감_뒤에는_투찰_수만_바뀌어도_같은_30분_칸에서_곧바로_부른다() -> None:
    before = _행("1", competitor_count=7)
    after = _행("1", competitor_count=8)
    baseline = _기준(before, observed_at=DEADLINE + timedelta(minutes=35))

    selection = _선택((after,), baseline, as_of=DEADLINE + timedelta(minutes=45))

    assert selection.reasons == {"1": "signal-changed"}


def test_기준에_없던_공고는_새_공고로_부른다() -> None:
    selection = _선택((_행("1"), _행("2")), _기준(_행("1")))

    assert selection.external_bid_ids == ("2",)
    assert selection.reasons == {"2": "new"}
    assert selection.unchanged_count == 1


def test_기준_관측_뒤_마감이_지났으면_신호가_같아도_부른다() -> None:
    deadline = BASELINE_AT + timedelta(minutes=10)
    row = _행("1", deadline_at=deadline)

    selection = _선택((row,), _기준(row), as_of=BASELINE_AT + timedelta(days=3))

    assert selection.reasons == {"1": "deadline-passed"}


def test_마감_뒤_창_안에서는_신호가_같아도_새_30분_칸에_들어선_회차에_부른다() -> None:
    deadline = BASELINE_AT - timedelta(hours=1)
    row = _행("1", deadline_at=deadline)

    inside = _선택((row,), _기준(row), as_of=deadline + POST_DEADLINE_REFETCH_WINDOW)
    outside = _선택(
        (row,),
        _기준(row),
        as_of=deadline + POST_DEADLINE_REFETCH_WINDOW + timedelta(seconds=1),
    )

    assert inside.reasons == {"1": "post-deadline-window"}
    assert outside.external_bid_ids == ()


def test_마감_뒤_창_안이라도_기준이_같은_30분_칸이면_다시_부르지_않는다() -> None:
    deadline = DEADLINE
    row = _행("1", deadline_at=deadline)
    baseline = _기준(row, observed_at=deadline + timedelta(minutes=35))

    same_slot = _선택((row,), baseline, as_of=deadline + timedelta(minutes=55))
    next_slot = _선택((row,), baseline, as_of=deadline + POST_DEADLINE_REFETCH_INTERVAL * 2)

    assert same_slot.external_bid_ids == ()
    assert same_slot.unchanged_count == 1
    # 칸 경계(마감 + 60분) 바로 그 시각부터 새 칸이다.
    assert next_slot.reasons == {"1": "post-deadline-window"}


def test_상태가_바뀌면_같은_30분_칸이어도_곧바로_부른다() -> None:
    deadline = DEADLINE
    before = _행("1", deadline_at=deadline, status_name="개찰")
    after = _행("1", deadline_at=deadline, status_name="낙찰")
    baseline = _기준(before, observed_at=deadline + timedelta(minutes=35))

    selection = _선택((after,), baseline, as_of=deadline + timedelta(minutes=45))

    assert selection.reasons == {"1": "signal-changed"}


@pytest.mark.parametrize("cycle_minutes", [5, 10, 15, 30])
def test_주기와_무관하게_마감_뒤_창에서는_마감_전이_한_번과_30분_칸_네_번만_부른다(
    cycle_minutes: int,
) -> None:
    # 회차가 모두 봉인되면 다음 회차의 기준 관측 시각은 직전 회차다. 30분 주기 시절의 설계(창 안 네 회차)가
    # 10분 주기에서도 그대로 지켜져야 한다(ADR 0037 후속, EAT-329).
    deadline = DEADLINE
    row = _행("1", deadline_at=deadline)
    cycle = timedelta(minutes=cycle_minutes)
    previous = deadline - cycle
    reasons: list[str] = []
    while previous + cycle <= deadline + POST_DEADLINE_REFETCH_WINDOW + cycle:
        as_of = previous + cycle
        selection = _선택((row,), _기준(row, observed_at=previous), as_of=as_of)
        reasons.extend(selection.reasons.values())
        previous = as_of

    assert reasons.count("deadline-passed") == 1
    assert reasons.count("post-deadline-window") == 4


def test_봉인되지_못한_회차가_건너뛴_칸은_다음_회차가_다시_부른다() -> None:
    # 마감 + 35분 회차가 상세 캡처에 실패해 봉인되지 않으면 기준은 마감 + 25분에 머문다.
    deadline = DEADLINE
    row = _행("1", deadline_at=deadline)
    stale_baseline = _기준(row, observed_at=deadline + timedelta(minutes=25))

    selection = _선택((row,), stale_baseline, as_of=deadline + timedelta(minutes=45))

    assert selection.reasons == {"1": "post-deadline-window"}


def test_마감이_아직_오지_않은_공고는_마감_규칙에_걸리지_않는다() -> None:
    row = _행("1", deadline_at=AS_OF + timedelta(minutes=1))

    assert _선택((row,), _기준(row)).external_bid_ids == ()


def test_기준이_없으면_전부_부르고_기준_release를_남기지_않는다() -> None:
    selection = _선택((_행("2"), _행("10")), None)

    assert selection.external_bid_ids == ("2", "10")
    assert selection.reason_counts() == {"no-baseline": 2, "unchanged": 0}
    assert selection.baseline_source_release_id is None


def test_좁히지_않는_모드는_기준이_있어도_전부_부른다() -> None:
    row = _행("1")

    selection = select_detail_refetch(
        (row,), mode="daily-reconcile", baseline=_기준(row), as_of=AS_OF
    )

    assert selection.reasons == {"1": "full-mode"}
    assert selection.baseline_source_release_id is None


def test_선택_ID는_숫자_순서로_정렬된다() -> None:
    selection = _선택((_행("10"), _행("9"), _행("100")), None)

    assert selection.external_bid_ids == ("9", "10", "100")


def test_naive_as_of는_거부한다() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        _선택((_행("1"),), None, as_of=datetime(2026, 9, 7))  # noqa: DTZ001


def test_선택과_이유는_일대일이어야_한다() -> None:
    with pytest.raises(ValueError, match="exactly one reason"):
        DetailSelection(
            external_bid_ids=("1",),
            reasons={},
            unchanged_count=0,
            baseline_source_release_id=None,
        )


_counts = st.integers(min_value=0, max_value=200)
_ids = st.lists(
    st.integers(min_value=1, max_value=10_000).map(str),
    min_size=0,
    max_size=30,
    unique=True,
)


@given(
    ids=_ids,
    counts=st.lists(_counts, min_size=30, max_size=30),
    flips=st.lists(st.booleans(), min_size=30, max_size=30),
)
def test_선택은_목록의_부분집합이고_건너뛴_수와_합이_목록_크기다(
    ids: list[str], counts: list[int], flips: list[bool]
) -> None:
    baseline_rows = tuple(
        _행(bid_id, competitor_count=count)
        for bid_id, count in zip(ids, counts, strict=False)
    )
    # 투찰 수는 모든 공고에서 오르고, 정정은 뒤집은 공고에만 있다. 고르는 기준은 정정뿐이어야 한다.
    current_rows = tuple(
        _행(
            row.external_bid_id,
            competitor_count=row.competitor_count + 1,
            last_changed_at=LAST_CHANGED + timedelta(hours=1) if flip else LAST_CHANGED,
        )
        for row, flip in zip(baseline_rows, flips, strict=False)
    )

    selection = _선택(current_rows, _기준(*baseline_rows))

    assert set(selection.external_bid_ids) <= {
        row.external_bid_id for row in current_rows
    }
    assert len(selection.external_bid_ids) + selection.unchanged_count == len(
        current_rows
    )
    expected = {
        row.external_bid_id
        for row, flip in zip(baseline_rows, flips, strict=False)
        if flip
    }
    assert set(selection.external_bid_ids) == expected


def test_dataclass_replace로_기준을_옮겨도_관측_시각은_aware여야_한다() -> None:
    baseline = _기준(_행("1"))
    with pytest.raises(ValueError, match="timezone-aware"):
        replace(baseline, observed_at=datetime(2026, 9, 7))  # noqa: DTZ001


def _결과_줄(
    rows: tuple[BidListRow, ...],
    baseline: RefetchBaseline | None,
    *,
    as_of: datetime = AS_OF,
) -> DetailSelection:
    return select_detail_refetch(rows, mode="poll-results", baseline=baseline, as_of=as_of)


def test_결과_줄은_상태_라벨이_바뀐_공고만_부른다() -> None:
    # 명단은 낙찰 전이 때 처음 공개된다(runtime §2.6). 투찰 수·마감·정정 같은 다른 신호는 정시 수집 몫이다.
    awarded_before = _행("1", status_name="개찰")
    awarded_after = _행("1", status_name="낙찰")
    count_before = _행("2", competitor_count=3)
    count_after = _행("2", competitor_count=9)
    same = _행("3")

    selection = _결과_줄((awarded_after, count_after, same), _기준(awarded_before, count_before, same))

    assert selection.reasons == {"1": "status-changed"}
    assert selection.unchanged_count == 2
    assert selection.baseline_source_release_id == BASELINE_ID


def test_결과_줄은_새_공고와_마감_뒤_창을_정시_수집에_맡긴다() -> None:
    deadline = AS_OF - timedelta(minutes=10)
    new = _행("1")
    passed = _행("2", deadline_at=deadline)
    baseline = _기준(_행("2", deadline_at=deadline), observed_at=deadline - timedelta(minutes=20))

    selection = _결과_줄((new, passed), baseline)

    assert selection.reasons == {}
    assert selection.unchanged_count == 2


def test_결과_줄은_기준이_없으면_아무것도_부르지_않는다() -> None:
    # 기준 없이 전부 부르면 5분마다 열린 공고 상세 수천 건을 다시 부르게 된다. 그 일은 정시 수집이 한다.
    selection = _결과_줄((_행("1", status_name="낙찰"),), None)

    assert selection.external_bid_ids == ()
    assert selection.unchanged_count == 1
