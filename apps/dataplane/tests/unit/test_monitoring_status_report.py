"""모듈 책임: 하루 두 번 상태 보고의 시각·계획 회차 수·구획 판정·문구·4096자 제한을 DB와 클러스터 없이 고정한다."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from eatbid.monitoring.explanation import explain
from eatbid.monitoring.report_schedule import (
    SEOUL,
    planned_poll_open_ticks,
    planned_watch_ticks,
    report_slot,
)
from eatbid.monitoring.state import UNOBSERVED, OpenViolation
from eatbid.monitoring.status_facts import (
    ApplicationFacts,
    CrawlerFacts,
    DatabaseFacts,
    NodeDisk,
    PublicationFacts,
    ReconcileFacts,
    StatusReport,
    Unavailable,
    WatchFacts,
    WorkloadFacts,
)
from eatbid.monitoring.status_report import (
    FAIL,
    OK,
    WARN,
    format_status_report,
    section_statuses,
)


def _kst(day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 9, day, hour, minute, tzinfo=SEOUL)


# 2026-09-29은 화요일이다.
_저녁 = report_slot(_kst(29, 20, 18))
assert _저녁 is not None


def _디스크(*, 남음: int, 전체: int = 200 * 1024**3) -> NodeDisk:
    return NodeDisk(
        node="eatbid-k3s", mountpoint="/", available_bytes=남음, size_bytes=전체
    )


def _정상_보고(**바꿀것: object) -> StatusReport:
    기본 = StatusReport(
        environment="prod",
        slot=_저녁,
        now=_kst(29, 20, 18),
        crawler=CrawlerFacts(
            planned=72,
            started=72,
            succeeded=72,
            failed=0,
            running=0,
            unfinished=0,
            published=1234,
            excluded=0,
            last_success_at=_kst(29, 19, 57),
            average_duration=timedelta(minutes=6),
            longest_duration=timedelta(minutes=9),
            reconcile=ReconcileFacts(
                status="published",
                started_at=_kst(29, 7, 0),
                ended_at=_kst(29, 7, 21),
                published=512,
            ),
        ),
        publication=PublicationFacts(
            stale_validated=0,
            backfill_complete=60,
            backfill_total=60,
            unresolved_exclusions=0,
            unresolved_windows=0,
        ),
        backend=(
            WorkloadFacts("server", 1, 1, 0, None, 200),
            WorkloadFacts("web", 1, 1, 0, None, 200),
        ),
        database=DatabaseFacts(
            size_bytes=3 * 1024**3,
            disk=_디스크(남음=150 * 1024**3),
            last_backup_at=_kst(29, 20, 5),
        ),
        deploy=(
            ApplicationFacts(
                "eatbid-prod",
                "Synced",
                "Healthy",
                "3f9c2a1d0b",
                ("eatbid-server@sha256:0c6c0292fd12",),
            ),
        ),
        problems=(),
    )
    return replace(기본, **바꿀것)  # type: ignore[arg-type]


def _판정(report: StatusReport) -> dict[str, str]:
    return {name: status for name, status, _ in section_statuses(report)}


def test_아침_보고는_08시10분부터_두_시간_안의_회차가_보내고_어제_저녁부터를_센다() -> (
    None
):
    slot = report_slot(_kst(29, 8, 18))

    assert slot is not None
    assert slot.label == "밤사이"
    assert (slot.start, slot.end) == (_kst(28, 20, 10), _kst(29, 8, 10))
    assert slot.due_at == _kst(29, 8, 10).astimezone(UTC)
    assert report_slot(_kst(29, 8, 3)) is None
    assert report_slot(_kst(29, 10, 10)) is None


def test_저녁_보고는_자정부터_20시10분까지를_센다() -> None:
    slot = report_slot(_kst(29, 21, 48))

    assert slot is not None
    assert slot.label == "오늘 하루"
    assert (slot.start, slot.end) == (_kst(29, 0, 0), _kst(29, 20, 10))
    assert report_slot(_kst(29, 12, 3)) is None


@pytest.mark.parametrize(
    ("start", "end", "planned"),
    [
        (_kst(29, 0, 0), _kst(29, 20, 10), 121),  # 평일 00:00~20:00
        (_kst(28, 20, 10), _kst(29, 8, 10), 72),  # 밤사이 20:10~08:00
        (_kst(27, 0, 0), _kst(27, 20, 10), 121),  # 일요일도 평일과 같다
        (_kst(29, 8, 5), _kst(29, 9, 0), 5),  # 08:10·20·30·40·50
        (_kst(29, 8, 1), _kst(29, 8, 9), 0),
    ],
    ids=["평일_하루", "밤사이", "일요일", "경계_중간", "빈_기간"],
)
def test_정시_수집_계획_회차는_요일과_시각을_가리지_않고_10분마다다(
    start: datetime, end: datetime, planned: int
) -> None:
    assert planned_poll_open_ticks(start, end) == planned


@pytest.mark.parametrize(
    ("start", "end", "planned"),
    [
        (_kst(29, 0, 0), _kst(29, 1, 0), 30),  # 00:01~00:59 홀수 분
        (_kst(29, 0, 1), _kst(29, 0, 3), 1),  # 끝은 들지 않는다
        (
            datetime(2026, 9, 29, 0, 0, 30, tzinfo=SEOUL),
            _kst(29, 0, 4),
            2,
        ),  # 00:01·00:03
        (_kst(29, 0, 2), _kst(29, 0, 3), 0),
    ],
    ids=["한_시간", "끝_제외", "초_올림", "빈_기간"],
)
def test_감시_줄_계획_회차는_홀수_분마다다(
    start: datetime, end: datetime, planned: int
) -> None:
    assert planned_watch_ticks(start, end) == planned


def test_감시_줄은_기록이_없으면_정상이고_실패나_빈_회차가_있으면_살펴보게_한다() -> (
    None
):
    assert "· 감시 줄: 이 기간 기록 없음" in format_status_report(_정상_보고())
    감시 = WatchFacts(
        published=3,
        no_new=590,
        held=4,
        paused=0,
        failed=1,
        missing=2,
        new_count=5,
        source_calls=1210,
    )
    보고 = _정상_보고(crawler=replace(_정상_보고().crawler, watch=감시))  # type: ignore[type-var]

    assert _판정(보고)["크롤러"] == WARN
    assert (
        "· 감시 줄: 598회 (발행 3, 새 공고 없음 590, 보류 4, 멈춤 0, 실패 1, 줄 없음 2) · 새 공고 5건 · eaT 호출 1,210회"
        in format_status_report(보고)
    )
    조용함 = replace(감시, failed=0, missing=0)
    assert (
        _판정(_정상_보고(crawler=replace(_정상_보고().crawler, watch=조용함)))["크롤러"]
        == OK
    )  # type: ignore[type-var]


def test_모두_정상이면_구획마다_정상이라고_말하고_위반이_없어도_보낸다() -> None:
    문구 = format_status_report(_정상_보고())

    assert 문구.startswith(
        "[prod] 오늘 하루 상태 보고 · 09-29 00:00 ~ 09-29 20:10\n✅ 전체 정상"
    )
    for name in ("크롤러", "발행", "백엔드·웹", "DB", "배포"):
        assert f"✅ {name} — 정상" in 문구
    assert "건너뛴 예약: 0회" in 문구
    assert (
        "디스크: 150.0GiB 남음 / 전체 200.0GiB (사용 25%, 경고선 80%) · 그중 DB 3.0GiB"
        in 문구
    )
    assert "일괄 대조(09-29 07:00): 성공 · 공고 512건 반영 · 21분 걸림" in 문구
    assert 문구.endswith("✅ 열린 문제 0건 — 없음")


def test_건너뛴_예약은_계획_대비_실행_부족분으로_센다() -> None:
    """실측: 08:00·08:30 회차가 각각 36분 걸려 사이 예약을 Forbid가 기록 없이 건너뛰었다."""
    크롤러 = replace(
        _정상_보고().crawler,  # type: ignore[type-var]
        started=66,
        succeeded=66,
        longest_duration=timedelta(minutes=36),
    )

    보고 = _정상_보고(crawler=크롤러)

    assert _판정(보고)["크롤러"] == WARN
    assert "건너뛴 예약: 6회 — 앞 회차가 길어" in format_status_report(보고)
    assert "최장 36분" in format_status_report(보고)


def test_계획이_있는데_성공이_하나도_없으면_크롤러는_문제다() -> None:
    크롤러 = replace(_정상_보고().crawler, started=3, succeeded=0, failed=3)  # type: ignore[type-var]

    assert _판정(_정상_보고(crawler=크롤러))["크롤러"] == FAIL


def test_일괄_대조가_기간에_없거나_실패하면_크롤러를_살펴보게_한다() -> None:
    없음 = replace(_정상_보고().crawler, reconcile=None)  # type: ignore[type-var]

    assert _판정(_정상_보고(crawler=없음))["크롤러"] == WARN
    assert "일괄 대조: 이 기간에 돌지 않음" in format_status_report(
        _정상_보고(crawler=없음)
    )


def test_모르는_값은_0이나_정상으로_뭉개지_않고_확인_못_함으로_적는다() -> None:
    모름 = Unavailable("PermissionError: 403")
    보고 = _정상_보고(
        crawler=모름,
        backend=모름,
        deploy=모름,
        database=DatabaseFacts(size_bytes=모름, disk=모름, last_backup_at=모름),
    )

    문구 = format_status_report(보고)

    assert 문구.count("확인 못 함(PermissionError: 403)") == 6
    assert {name: status for name, status in _판정(보고).items() if name != "발행"} == {
        "크롤러": WARN,
        "백엔드·웹": WARN,
        "DB": WARN,
        "배포": WARN,
    }
    assert "✅ 전체 정상" not in 문구


def test_백업이_세_시간_넘게_없으면_DB는_문제다() -> None:
    오래됨 = DatabaseFacts(
        size_bytes=1, disk=_디스크(남음=150 * 1024**3), last_backup_at=_kst(29, 16, 5)
    )

    assert _판정(_정상_보고(database=오래됨))["DB"] == FAIL


def test_노드_디스크를_80퍼센트_넘게_쓰면_살펴보게_한다() -> None:
    찼음 = DatabaseFacts(
        size_bytes=17 * 1024**3,
        disk=_디스크(남음=30 * 1024**3),
        last_backup_at=_kst(29, 20, 5),
    )

    assert _판정(_정상_보고(database=찼음))["DB"] == WARN
    assert "사용 85%" in format_status_report(_정상_보고(database=찼음))


def test_DB가_PVC_선언_용량보다_커도_디스크가_넉넉하면_정상이다() -> None:
    """2026-12-08 보고는 local-path PVC의 선언 용량 2Gi를 분모로 "약 3338%"라고 했다(#388). 한도는 노드 디스크다."""
    큼 = DatabaseFacts(
        size_bytes=67 * 1024**3,
        disk=_디스크(남음=160 * 1024**3, 전체=290 * 1024**3),
        last_backup_at=_kst(29, 20, 5),
    )

    문구 = format_status_report(_정상_보고(database=큼))

    assert _판정(_정상_보고(database=큼))["DB"] == OK
    assert "%" in 문구 and "3338" not in 문구 and "볼륨" not in 문구


def test_정시_수집에서_결과_없이_끝난_회차는_진행_중과_따로_세고_살펴보게_한다() -> (
    None
):
    """같은 회차의 닫히지 않은 쌍둥이 행이 "진행 중 72"로 보였다(2026-12-08, #388). 세는 쪽은 status_collect가 맡고,
    여기서는 끝맺지 못한 회차가 진행 중이라는 말로 숨지 않는지 본다."""
    크롤러 = replace(
        _정상_보고().crawler,  # type: ignore[type-var]
        succeeded=70,
        unfinished=2,
    )

    문구 = format_status_report(_정상_보고(crawler=크롤러))

    assert "계획 72회 중 72회 실행 (성공 70, 실패 0, 결과 없이 끝남 2)" in 문구
    assert "진행 중" not in 문구
    assert _판정(_정상_보고(crawler=크롤러))["크롤러"] == WARN


@pytest.mark.parametrize(
    ("status", "ended_at", "기대_문구", "기대_판정"),
    [
        ("published", _kst(29, 7, 4), "성공 · 공고 512건 반영 · 4분 걸림", OK),
        ("failed", _kst(29, 7, 4), "실패 — 이 기간 바뀐 공고 내용이", WARN),
        ("validated", None, "결과 없이 끝남 — 13시간 18분 지나도", WARN),
    ],
)
def test_일괄_대조는_결과마다_뜻이_있는_숫자만_적는다(
    status: str, ended_at: datetime | None, 기대_문구: str, 기대_판정: str
) -> None:
    """ "validated · 공고 0건 · 아직 도는 중"처럼 서로 모순인 줄을 내지 않는다(2026-12-08, #388)."""
    대조 = ReconcileFacts(
        status=status, started_at=_kst(29, 7, 0), ended_at=ended_at, published=512
    )
    크롤러 = replace(_정상_보고().crawler, reconcile=대조)  # type: ignore[type-var]

    문구 = format_status_report(_정상_보고(crawler=크롤러))

    assert f"일괄 대조(09-29 07:00): {기대_문구}" in 문구
    assert _판정(_정상_보고(crawler=크롤러))["크롤러"] == 기대_판정


def test_막_시작한_일괄_대조는_도는_중이라고_적고_살펴볼_것으로_세지_않는다() -> None:
    대조 = ReconcileFacts(
        status="running", started_at=_kst(29, 20, 0), ended_at=None, published=0
    )
    크롤러 = replace(_정상_보고().crawler, reconcile=대조)  # type: ignore[type-var]

    문구 = format_status_report(_정상_보고(crawler=크롤러))

    assert "일괄 대조(09-29 20:00): 도는 중 (18분째)" in 문구
    assert _판정(_정상_보고(crawler=크롤러))["크롤러"] == OK


def test_준비가_모자라거나_응답이_오류면_백엔드는_문제고_기간_안_재시작은_살펴볼_것이다() -> (
    None
):
    죽음 = (WorkloadFacts("server", 0, 1, 4, None, 200),)
    오류 = (WorkloadFacts("web", 1, 1, 0, None, 502),)
    재시작 = (WorkloadFacts("server", 1, 1, 2, _kst(29, 13, 0), 200),)

    assert _판정(_정상_보고(backend=죽음))["백엔드·웹"] == FAIL
    assert _판정(_정상_보고(backend=오류))["백엔드·웹"] == FAIL
    assert _판정(_정상_보고(backend=재시작))["백엔드·웹"] == WARN


def test_배포가_저장소와_다르면_문제고_진행_중이면_살펴볼_것이다() -> None:
    다름 = (ApplicationFacts("eatbid-prod", "OutOfSync", "Healthy", None, ()),)
    진행 = (ApplicationFacts("eatbid-prod", "Synced", "Progressing", None, ()),)

    assert _판정(_정상_보고(deploy=다름))["배포"] == FAIL
    assert _판정(_정상_보고(deploy=진행))["배포"] == WARN


def _문제(index: int, *, severity: str = "normal") -> OpenViolation:
    return OpenViolation(
        key=f"k{index}",
        first_seen_at=(_kst(26, 9) + timedelta(minutes=index)).isoformat(),
        title=f"기대 {index}",
        severity=severity,
        explanation=explain(
            f"문제 {index}가 생겼습니다" + "…" * 30,
            "화면 일부가 비어 보입니다" + "…" * 30,
            severity=severity,
        ),
    )


def test_열린_문제는_한_줄씩_나이_무슨_일_영향_급함을_적는다() -> None:
    보고 = _정상_보고(problems=(_문제(1, severity="critical"),))

    문구 = format_status_report(보고)

    assert "❌ 열린 문제 1건\n❌ 3일째 · 문제 1가 생겼습니다" in 문구
    assert "   영향: 화면 일부가 비어 보입니다" in 문구
    assert "   급함: 지금 봐야 함" in 문구
    assert 문구.splitlines()[1] == "❌ 살펴볼 곳 1곳: 열린 문제"


def test_관측_못_한_채_물려받은_문제는_설명을_지어내지_않는다() -> None:
    물려받음 = OpenViolation(
        key="node-health:not-ready:vm",
        first_seen_at=_kst(29, 9).isoformat(),
        title="노드가 정상이다",
        severity="critical",
        observation=UNOBSERVED,
    )

    문구 = format_status_report(_정상_보고(problems=(물려받음,)))

    assert "노드가 정상이다 (이번엔 확인 못 함)" in 문구
    assert "영향: 확인 못 함" in 문구


def test_문제가_많아도_4096자를_넘지_않고_넘친_문제는_몇_건인지_남긴다() -> None:
    보고 = _정상_보고(problems=tuple(_문제(index) for index in range(60)))

    문구 = format_status_report(보고)

    assert len(문구) <= 4096
    assert "외 " in 문구 and "(monitoring.violation 표에 전부 있음)" in 문구
    # 구획 보고가 문제 목록에 밀려 잘리지 않는다.
    assert "✅ 배포 — 정상" in 문구
    assert OK in 문구


def _위반(key: str, 처음: datetime, *, severity: str = "normal") -> OpenViolation:
    return OpenViolation(
        key=key,
        first_seen_at=처음.isoformat(),
        title="발행에서 뺀 공고가 아직 어느 revision도 얻지 못했다",
        severity=severity,
        explanation=explain(
            "발행에서 뺀 공고가 아직 어느 판으로도 채워지지 않았습니다",
            "빠진 공고 몇 건이 화면과 분석에서 보이지 않습니다",
            severity=severity,
        ),
    )


def test_같은_기대의_위반은_한_줄로_묶고_기간과_항목을_적는다() -> None:
    """2026-12-08 보고는 같은 종류 10건을 10줄로 되풀이해 보고의 절반을 덮었다(#388)."""
    지금 = datetime(2026, 12, 9, 8, 10, tzinfo=SEOUL)
    창들 = tuple(
        _위반(
            f"unresolved-exclusion:2021060{index}:2021063{index}",
            지금 - timedelta(days=77 - index * 4),
        )
        for index in range(6)
    )
    품목 = OpenViolation(
        key="item-vocabulary-gap:org_round_summary:과자류",
        first_seen_at=(지금 - timedelta(days=79)).isoformat(),
        title="품목",
        explanation=explain(
            "품목 이름에 우리가 모르는 낱말이 나타났습니다", "품목 미상"
        ),
    )

    문구 = format_status_report(_정상_보고(now=지금, problems=(*창들, 품목)))

    assert "⚠️ 열린 문제 7건(2가지)" in 문구
    assert "⚠️ 79일째 · 품목 이름에 우리가 모르는 낱말이 나타났습니다\n" in 문구
    assert (
        "⚠️ 57~77일째 · 발행에서 뺀 공고가 아직 어느 판으로도 채워지지 않았습니다 — 6건 "
        "(20210600:20210630, 20210601:20210631, 20210602:20210632, 20210603:20210633 외 2)"
    ) in 문구
    assert 문구.count("영향: 빠진 공고 몇 건이") == 1


@pytest.mark.parametrize(
    ("열린_기간", "severity", "기대_급함"),
    [
        (timedelta(hours=3), "normal", "오늘 안에 보면 됨"),
        (timedelta(days=3), "normal", "며칠째 그대로"),
        (timedelta(days=77), "normal", "일주일 넘게 그대로 — 저절로 풀리지 않습니다"),
        (timedelta(days=77), "critical", "지금 봐야 함"),
    ],
)
def test_보고의_급함은_열린_기간에_따라_바뀐다(
    열린_기간: timedelta, severity: str, 기대_급함: str
) -> None:
    """ "오늘 안에 보면 됨"이 77일 반복되면 급함 문장이 거짓이 된다(#388)."""
    지금 = datetime(2026, 12, 9, 8, 10, tzinfo=SEOUL)
    위반 = _위반("unresolved-exclusion:a:b", 지금 - 열린_기간, severity=severity)

    문구 = format_status_report(_정상_보고(now=지금, problems=(위반,)))

    assert f"   급함: {기대_급함}" in 문구


def test_issue로_넘긴_위반은_판정과_살펴볼_곳에서_빠지고_넘긴_줄로_접힌다() -> None:
    """17건이 이미 issue로 넘어갔는데도 77일째 '급함'으로 되풀이돼 새 문제를 가렸다(#536)."""
    지금 = datetime(2026, 12, 9, 8, 10, tzinfo=SEOUL)
    넘긴_창 = _위반("unresolved-exclusion:20210601:20210630", 지금 - timedelta(days=62))
    넘긴_창2 = _위반("unresolved-exclusion:20160801:20160831", 지금 - timedelta(days=57))
    죽은_release = OpenViolation(
        key="planned-release-age",
        first_seen_at=(지금 - timedelta(days=55)).isoformat(),
        title="planned",
        detail="stale_planned_releases=3, oldest_as_of=2026-09-16",
        explanation=explain("수집은 했는데 발행까지 가지 못한 묶음이 쌓였습니다", "옛 내용"),
    )

    문구 = format_status_report(
        _정상_보고(now=지금, problems=(넘긴_창, 넘긴_창2, 죽은_release))
    )

    assert "열린 문제" not in 문구.splitlines()[1]
    assert "✅ 열린 문제 0건 — 없음" in 문구
    assert "↪ issue로 넘긴 문제 3건" in 문구
    assert (
        "· #389 57~62일째 · 발행에서 뺀 공고가 아직 어느 판으로도 채워지지 않았습니다 — 2건\n"
        "   넘긴 이유: eaT 원문 오기"
    ) in 문구
    # 행을 가르는 key가 없는 기대는 넘긴 뒤 수가 늘어도 보이게 detail을 싣는다.
    assert "· #391 55일째 · 수집은 했는데" in 문구
    assert "   지금: stale_planned_releases=3, oldest_as_of=2026-09-16" in 문구
    assert "급함: 일주일 넘게" not in 문구


def test_넘긴_목록에_없는_같은_기대의_새_위반은_열린_문제로_남는다() -> None:
    """기대 통째로 넘기면 새 창의 새 원인이 옛 issue 뒤에 숨는다."""
    지금 = datetime(2026, 12, 9, 8, 10, tzinfo=SEOUL)
    새_창 = _위반("unresolved-exclusion:20261101:20261130", 지금 - timedelta(hours=3))

    문구 = format_status_report(_정상_보고(now=지금, problems=(새_창,)))

    assert "⚠️ 열린 문제 1건" in 문구
    assert "↪ issue로 넘긴" not in 문구


def test_critical_위반은_넘김_선언이_있어도_열린_문제로_남는다() -> None:
    """critical은 1시간마다 다시 울리는데 보고만 접으면 둘이 서로 다른 말을 한다."""
    지금 = datetime(2026, 12, 9, 8, 10, tzinfo=SEOUL)
    위반 = _위반("planned-release-age", 지금 - timedelta(days=1), severity="critical")

    문구 = format_status_report(_정상_보고(now=지금, problems=(위반,)))

    assert "❌ 열린 문제 1건" in 문구
    assert "↪ issue로 넘긴" not in 문구
