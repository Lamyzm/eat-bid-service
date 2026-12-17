from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
import pytest

from eatbid.failures.errors import SourceUnavailableError
from eatbid.ingest.postgres_watch import WatchControlState, WatchTick
from eatbid.pipeline.discover import DiscoveryResult
from eatbid.pipeline.normalize import DataQuarantinedError
from eatbid.pipeline.refetch_baseline import baseline_run_modes
from eatbid.pipeline.watch_tick import BACKOFF_INTERVAL, WatchTickPlan, run_watch_tick
from eatbid.watch_stages import CountingTransport

UID = UUID("80636000-0000-0000-0000-000000000001")
STARTED = datetime(2026, 12, 11, 3, 1, tzinfo=UTC)
NO_CONTROL = WatchControlState(paused_until=None, backoff_since=None, acknowledged_at=None)


class _단계:
    """감시 회차가 부르는 일을 순서대로 적는 대역이다."""

    def __init__(
        self,
        *,
        control: WatchControlState = NO_CONTROL,
        hold_since: datetime | None = None,
        last_called: datetime | None = None,
        new_ids: tuple[str, ...] = (),
        capture_error: dict[str, Exception] | None = None,
        normalize_error: dict[int, Exception] | None = None,
        validate_error: Exception | None = None,
        discover_error: Exception | None = None,
    ) -> None:
        self.calls: list[str] = []
        self.ticks: list[WatchTick] = []
        self._control = control
        self._hold_since = hold_since
        self._last_called = last_called
        self._new_ids = new_ids
        self._capture_error = capture_error or {}
        self._normalize_error = normalize_error or {}
        self._validate_error = validate_error
        self._discover_error = discover_error

    def close_abandoned(self, now: datetime) -> None:
        self.calls.append("close-abandoned")

    def control(self) -> WatchControlState:
        return self._control

    def open_hold_since(self, now: datetime) -> datetime | None:
        return self._hold_since

    def open_backoff(self, since: datetime, now: datetime) -> None:
        self.calls.append(f"backoff:{since.isoformat()}")

    def last_called_at(self) -> datetime | None:
        return self._last_called

    def discover(self, plan: WatchTickPlan) -> DiscoveryResult:
        self.calls.append("discover")
        if self._discover_error is not None:
            raise self._discover_error
        listed = tuple(sorted({"1", "2", "3", *self._new_ids}, key=int))
        return DiscoveryResult(
            source_release_id=plan.source_release_id,
            expected_count=len(listed),
            external_bid_ids=listed,
            observation_ids=(1,),
            detail_run_id=plan.detail_run_id,
            detail_request_unit_ids=(),
            discovered_manifest_sha256="0" * 64,
            detail_external_bid_ids=self._new_ids,
            refetch_reason_counts={},
            baseline_source_release_id=None,
        )

    def capture(self, plan: WatchTickPlan, external_bid_id: str) -> int:
        self.calls.append(f"capture:{external_bid_id}")
        if external_bid_id in self._capture_error:
            raise self._capture_error[external_bid_id]
        return int(external_bid_id) * 10

    def normalize(self, plan: WatchTickPlan, observation_id: int, now: datetime) -> None:
        self.calls.append(f"normalize:{observation_id}")
        if observation_id in self._normalize_error:
            raise self._normalize_error[observation_id]

    def count_record_failures(self, plan: WatchTickPlan, now: datetime) -> None:
        self.calls.append("count")

    def seal_empty(self, plan: WatchTickPlan, now: datetime) -> None:
        self.calls.append("seal-empty")

    def validate(self, plan: WatchTickPlan, now: datetime) -> None:
        self.calls.append("validate")
        if self._validate_error is not None:
            raise self._validate_error

    def project(self, plan: WatchTickPlan, now: datetime) -> None:
        self.calls.append("project")

    def close_failed(self, plan: WatchTickPlan, category: str, now: datetime) -> None:
        self.calls.append(f"close-failed:{category}")

    def record_tick(self, tick: WatchTick) -> None:
        self.ticks.append(tick)

    def source_calls(self) -> int:
        return 7


def _돌린다(stages: _단계) -> WatchTick:
    reported: list[str] = []
    tick = run_watch_tick(
        WatchTickPlan(workflow_uid=UID, started_at=STARTED, build_sha="a" * 64, parser_version="eat-v6"),
        stages,
        clock=lambda: STARTED + timedelta(seconds=40),
        report_failure=lambda key, category, error: reported.append(f"{key}:{category}"),
    )
    assert stages.ticks == [tick]
    return tick


def test_새_공고가_없으면_목록만_봉인하고_발행_없이_no_new로_끝난다() -> None:
    stages = _단계()
    tick = _돌린다(stages)
    assert stages.calls == ["close-abandoned", "discover", "seal-empty"]
    assert (tick.outcome, tick.new_count, tick.detail_run_id) == ("no-new", 0, None)
    assert tick.discovery_run_id == UID
    assert tick.source_calls == 7


def test_새_공고는_정시_수집과_같은_단계를_차례로_밟고_발행_전에_실패_수를_센다() -> None:
    stages = _단계(new_ids=("4", "5"))
    tick = _돌린다(stages)
    assert stages.calls == [
        "close-abandoned",
        "discover",
        "capture:4",
        "capture:5",
        "normalize:40",
        "normalize:50",
        "count",
        "validate",
        "project",
    ]
    assert (tick.outcome, tick.new_count) == ("published", 2)
    assert tick.detail_run_id is not None


def test_멈춤_중에는_eaT를_부르지_않고_paused로_끝난다() -> None:
    stages = _단계(
        control=WatchControlState(
            paused_until=STARTED + timedelta(minutes=30), backoff_since=None, acknowledged_at=None
        )
    )
    tick = _돌린다(stages)
    assert stages.calls == ["close-abandoned"]
    assert (tick.outcome, tick.source_calls, tick.discovery_run_id) == ("paused", 0, None)


def test_공용_보류가_열려_있으면_held로_끝나고_보류_시각으로_물러서기를_연다() -> None:
    held_at = STARTED - timedelta(minutes=5)
    stages = _단계(hold_since=held_at)
    tick = _돌린다(stages)
    assert stages.calls == ["close-abandoned", f"backoff:{held_at.isoformat()}"]
    assert (tick.outcome, tick.source_calls) == ("held", 0)


@pytest.mark.parametrize(
    ("last_called", "expected"),
    [
        (STARTED - BACKOFF_INTERVAL + timedelta(minutes=1), "held"),
        (STARTED - BACKOFF_INTERVAL, "no-new"),
    ],
)
def test_사람이_확인하기_전_물러서기에서는_10분_간격으로만_eaT를_부른다(
    last_called: datetime, expected: str
) -> None:
    stages = _단계(
        control=WatchControlState(
            paused_until=None, backoff_since=STARTED - timedelta(hours=3), acknowledged_at=None
        ),
        last_called=last_called,
    )
    assert _돌린다(stages).outcome == expected


def test_사람이_보류_뒤에_확인했으면_2분_주기로_돌아간다() -> None:
    stages = _단계(
        control=WatchControlState(
            paused_until=None,
            backoff_since=STARTED - timedelta(hours=3),
            acknowledged_at=STARTED - timedelta(hours=1),
        ),
        last_called=STARTED - timedelta(minutes=2),
    )
    assert _돌린다(stages).outcome == "no-new"


def test_격리는_회차_실패가_아니고_발행_검증의_허용_수가_정한다() -> None:
    stages = _단계(
        new_ids=("4", "5"), normalize_error={40: DataQuarantinedError(40, "source returned HTTP 404")}
    )
    tick = _돌린다(stages)
    assert tick.outcome == "published"
    assert "count" in stages.calls


def test_상세_전송_실패는_다른_건을_마저_부른_뒤_회차를_실패로_닫는다() -> None:
    stages = _단계(
        new_ids=("4", "5"), capture_error={"4": SourceUnavailableError("timeout", attempts=3)}
    )
    tick = _돌린다(stages)
    assert stages.calls == [
        "close-abandoned",
        "discover",
        "capture:4",
        "capture:5",
        "close-failed:TRANSIENT_NETWORK",
    ]
    assert (tick.outcome, tick.failure_category, tick.new_count) == ("failed", "TRANSIENT_NETWORK", 2)


def test_발행_검증이_실패해도_공고_단위_실패는_이미_세었다() -> None:
    from eatbid.failures.errors import PublicationFailedError

    stages = _단계(new_ids=("4",), validate_error=PublicationFailedError("DATA_QUARANTINED", publication_id=UID))
    tick = _돌린다(stages)
    assert stages.calls.index("count") < stages.calls.index("validate")
    assert (tick.outcome, tick.failure_category) == ("failed", "DATA_QUARANTINED")


def test_목록_실패는_run_없이_실패_줄을_남긴다() -> None:
    stages = _단계(discover_error=SourceUnavailableError("timeout", attempts=3))
    tick = _돌린다(stages)
    assert (tick.outcome, tick.discovery_run_id, tick.detail_run_id) == ("failed", None, None)
    assert stages.calls[-1] == "close-failed:TRANSIENT_NETWORK"


def test_감시_회차_id는_정시_수집_discover_템플릿과_같은_규칙으로_Workflow_uid에서_나온다() -> None:
    import uuid

    plan = WatchTickPlan(workflow_uid=UID, started_at=STARTED, build_sha="a" * 64, parser_version="eat-v6")
    assert plan.discovery_run_id == UID
    assert plan.source_release_id == uuid.uuid5(UID, "eatbid:source-release")
    assert plan.detail_run_id == uuid.uuid5(UID, "eatbid:detail-run")
    assert plan.publication_id == uuid.uuid5(UID, "eatbid:publication")


def test_감시_줄은_정시_수집의_목록_기준_release가_되지_않는다() -> None:
    assert "watch" not in baseline_run_modes("watch")
    assert "watch" not in baseline_run_modes("poll-open")
    assert "watch" not in baseline_run_modes("poll-results")


def test_전송_위_세기는_재시도까지_요청마다_하나씩_센다() -> None:
    inner = httpx.MockTransport(lambda request: httpx.Response(503 if request.url.path == "/a" else 200))
    counting = CountingTransport(inner)
    with httpx.Client(transport=counting) as client:
        client.get("https://example.test/a")
        client.get("https://example.test/a")
        client.get("https://example.test/b")
    assert counting.sent == 3


def test_감시_상세_대상은_목록에_있는_new뿐이고_원천_키_순서다() -> None:
    from types import SimpleNamespace

    from eatbid.pipeline.refetch_policy import select_watch_detail

    rows = [SimpleNamespace(external_bid_id=key) for key in ("12", "3", "40")]
    selection = select_watch_detail(rows, ("40", "3", "999"))  # type: ignore[arg-type]
    assert selection.external_bid_ids == ("3", "40")
    assert dict(selection.reasons) == {"3": "new", "40": "new"}
    assert selection.unchanged_count == 1
    assert selection.baseline_source_release_id is None


@pytest.mark.parametrize(("value", "accepted"), [("1", True), ("120", True), ("121", False), ("0", False)])
def test_감시_멈춤은_1분에서_120분까지만_받는다(value: str, accepted: bool) -> None:
    import argparse

    from eatbid.cli.arguments import pause_minutes

    if accepted:
        assert pause_minutes(value) == int(value)
    else:
        with pytest.raises(argparse.ArgumentTypeError):
            pause_minutes(value)


def test_감시_멈춤_명령은_멈춤_풀기_확인_중_하나만_받는다() -> None:
    from eatbid.cli import build_parser

    parser = build_parser()
    assert parser.parse_args(["watch-pause", "--ack", "--by", "kano"]).action == "ack"
    assert parser.parse_args(["watch-pause", "--resume", "--by", "kano"]).action == "resume"
    paused = parser.parse_args(["watch-pause", "--minutes", "30", "--by", "kano", "--reason", "배포"])
    assert (paused.action, paused.minutes) == (None, 30)
    with pytest.raises(SystemExit):
        parser.parse_args(["watch-pause", "--ack", "--resume", "--by", "kano"])
