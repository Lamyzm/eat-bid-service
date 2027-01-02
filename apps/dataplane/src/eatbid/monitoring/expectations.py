"""모듈 책임: 운영이 지켜야 할 기대를 선언 목록 하나로 두고, 주입된 질의 실행기로 위반만 판정한다.

왜 질의로 선언하는가: 파이프라인의 진실은 PostgreSQL이고 지표는 파생물이다(ADR 0046 결정 4). 지표에서
판정하면 지표 수집이 멈춘 순간 조용히 정상으로 보인다. 그래서 각 기대는 DB에 직접 묻고, 만족하면 0행을
돌려주고 어긋나면 위반을 설명하는 행을 돌려준다.

왜 순수 함수인가: 임계와 문구는 DB 없이 검증할 수 있어야 한다. I/O는 호출자가 넣는다.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from eatbid.learned_pick.seat_target import SEAT_TARGETS_SELECT
from eatbid.pipeline.replay_target import (
    STALLED_PROJECTING_AFTER,
    STALLED_VALIDATED_AFTER,
)

from .explanation import Explanation, check_failed_explanation, urgency_for
from .value_coverage import value_coverage_expectations
from .value_deadline import value_deadline_expectation

AUCTION_E2E_SLO = "auction-e2e-slo"
"""끝에서 끝까지 지연 SLO 기대의 이름이다. ADR 0115와 runbook §4.14가 이 이름으로 부른다."""

REPLAY_DEADLINE = "8 hours"
"""replay 한 회차의 실행 상한. `infra/base/workflows/replay-advance.yaml`의 activeDeadlineSeconds와 같아야 한다
(infra 계약 시험이 묶는다). replay가 남기는 발행 시각은 시작 시각이라, 이만큼 앞선 replay 발행만 "그 시각에 보였다"고
말할 수 있다(#388)."""

QueryRunner = Callable[[str, Mapping[str, Any]], Sequence[Mapping[str, Any]]]

# `ingest.backfill_coverage`의 창 가운데 전진이 보는 것은 달 전체 창뿐이다(pipeline/advance.py의
# month_windows). poll-open이 남기는 하루 창은 전진 대상이 아니므로 "전진이 건너뛴 창" 기대의 대상도
# 아니다 — 실시간 창은 하루 종일 discover가 공고를 더해 완결이 열렸다 닫혔다 하므로 여기서 보면 회차마다
# 열림·해소가 오간다(2026-09-16 20260916 창, EAT-240). 실시간 회차의 실패는 cron-workflow 기대가 든다.
# 창 값은 소스 요청 파라미터의 YYYYMMDD 문자열이라 그 형식으로만 해석한다.
MONTH_WINDOW_PREDICATE = """
    window_start = to_char(date_trunc('month', to_date(window_start, 'YYYYMMDD')), 'YYYYMMDD')
    and window_end = to_char(
        date_trunc('month', to_date(window_start, 'YYYYMMDD')) + interval '1 month' - interval '1 day',
        'YYYYMMDD'
    )
"""


@dataclass(frozen=True)
class Expectation:
    """하나의 기대. `sql`은 만족하면 0행, 어긋나면 위반 행을 돌려준다.

    `runbook`은 알림 문구에 그대로 실린다. 대응 문서 위치가 알림에 없으면 받는 사람이 무엇을 해야 할지
    다시 찾아야 하고, 그 사이가 사고 시간이 된다.
    """

    key: str
    title: str
    runbook: str
    sql: str
    parameters: Mapping[str, Any]
    # 여러 행을 낼 수 있는 기대는 행을 가르는 컬럼을 적는다. 없으면 행마다 같은 key가 되고, 상태 파일은
    # key로 집합을 만들므로 한 행이 다른 행을 덮어쓴다. 그러면 이미 열려 있는 위반 하나가 새로 생긴
    # 위반을 통째로 가린다 — 2026-09-06부터 `running`으로 남은 reference run 하나가 실제로 이틀 동안
    # backfill 멈춤 감시를 눈멀게 하고 있었다.
    key_columns: tuple[str, ...] = ()
    # 재알림 정책이 매달리는 값이다(ADR 0054 결정 1). critical은 미해결이면 60분마다 다시 울리고, normal은
    # 아침 요약에만 실린다. 기본이 normal인 이유는 새 기대를 더할 때 조용한 쪽이 안전하기 때문이다 —
    # critical은 "지금 당장 사람이 움직여야 한다"는 뜻이고 그것은 선언으로 정한다.
    severity: str = "normal"
    # 알림 맨 앞에 서는 사람 말 두 문장. title은 "지켜야 할 것"을 적은 기대의 이름이라 어긋났을 때 무슨 일이
    # 벌어졌는지·화면이 어떻게 틀리는지를 말하지 않는다. 선언된 기대에 둘이 비어 있으면 검사가 막는다.
    what: str = ""
    impact: str = ""

    def explanation(self) -> Explanation:
        return Explanation(
            what=self.what or self.title,
            impact=self.impact or "확인 못 함",
            urgency=urgency_for(self.severity),
        )


@dataclass(frozen=True)
class Violation:
    key: str
    title: str
    runbook: str
    detail: str
    severity: str = "normal"
    # 사람 말 설명. 없으면 문구가 title로 물러선다 — 검사용으로 손으로 만든 위반을 위한 여지이며, 운영
    # 경로(기대·백업·클러스터·GitHub)가 만드는 위반은 전부 채운다(test_monitoring_explanation).
    explanation: Explanation | None = None


def _detail(row: Mapping[str, Any]) -> str:
    return ", ".join(f"{name}={value}" for name, value in row.items())


def _row_key(expectation: Expectation, row: Mapping[str, Any]) -> str:
    """행마다 다른 key를 만든다. 가르는 컬럼을 선언하지 않은 기대는 기대 key를 그대로 쓴다.

    선언한 컬럼이 결과에 없으면 `unknown`으로 채운다. 그 경우 여러 행이 다시 한 key로 합쳐지지만,
    질의를 잘못 적었다는 이유로 감시를 멈추는 것보다는 덜 알리는 쪽이 낫다.
    """
    if not expectation.key_columns:
        return expectation.key
    parts = [str(row.get(column, "unknown")) for column in expectation.key_columns]
    return ":".join([expectation.key, *parts])


# 그 모드의 회차가 정한 시간 안에 **시작했는가**만 본다. 매일 24시간 도는 수집(ADR 0133)에 쓰므로 요일과 시각을 묻지 않고,
# 공고가 0건이어도 회차는 시작하므로 밤과 주말에 새 공고가 없는 것은 위반이 아니다.
#
# 소스 보류 중에는 회차가 소스를 부르기 전에 끝나 run을 남기지 않는다(ADR 0055 결정 3). 그 사고는 `source-hold`가 이미
# 알리므로, 보류가 풀린 시각까지는 돌고 있던 것으로 본다. 보류가 풀린 뒤에도 정한 시간 동안 돌지 않으면 연다.
#
# 조건이 where가 아니라 having에 있는 이유: 표가 비어도 한 행을 내야 "한 번도 안 돌았다"가 위반이 된다.
RUN_NOT_STARTED_SQL = """
    select max(r.started_at) as last_started_at
      from ingest.run r
     where r.mode = %(mode)s
    having coalesce(
             greatest(
               max(r.started_at),
               (select max(coalesce(h.released_at, h.release_after)) from ingest.source_hold h)
             ),
             '-infinity'::timestamptz
           ) < now() - %(stall_after)s::interval
"""

# 2026-09-10 사고 여섯 중 다섯이 예외가 아니라 조용한 멈춤이었다. 그 다섯을 이 목록이 직접 겨눈다.
# 임계는 넉넉하게 잡는다. 좁게 잡으면 정상 변동에도 울려 사람이 알림을 무시하게 된다.
EXPECTATIONS: tuple[Expectation, ...] = (
    Expectation(
        key="backfill-progress",
        title="실행 중인 backfill이 진행하고 있다",
        what="과거 공고를 채우는 백필이 90분 넘게 한 건도 새로 받지 못한 채 멈춰 있습니다",
        impact="5년치 과거 공고가 늦게 채워져 분석 화면의 과거 구간이 그만큼 비어 있습니다. 오늘 공고 수집에는 영향이 없습니다",
        runbook="docs/operations/collection-runbook.md#44-재부팅컨트롤러-재시작이-남긴-semaphore-교착-풀기-2026-09-10-eat-129",
        # 왜 관측의 최신 fetched_at을 보는가: workflow가 Running이어도 자물쇠에 막히면 아무것도
        # 진행하지 않는다(2026-09-10 2시간 교착). 상태가 아니라 전진을 본다. `request_unit`에는 시각
        # 컬럼이 없으므로(2026-09-11 실제 스키마 확인) 전진의 증거는 관측이 들어온 시각이다.
        # run이 막 시작해 아직 관측이 없는 구간을 위반으로 보지 않도록 run의 시작 시각도 함께 본다.
        # workflow_name이 있으면 R2 보관 로그 접두사를 detail에 함께 적는다. 알림을 받은 사람이 run_id로
        # Workflow 객체를 찾을 필요 없이(TTL로 이미 없을 수 있다) 로그로 바로 간다(EAT-231).
        sql="""
            select r.run_id::text as run_id,
                   r.mode as mode,
                   r.started_at as started_at,
                   max(o.fetched_at) as last_observation_at,
                   case when r.workflow_name is null then null
                        else 'workflow-logs/' || to_char(r.started_at at time zone 'UTC', 'YYYY/MM')
                             || '/' || r.workflow_name || '/'
                   end as logs
              from ingest.run r
              left join ingest.raw_observation o using (run_id)
             where r.status = 'running'
               and r.started_at < now() - %(stall_after)s::interval
             group by r.run_id, r.mode, r.started_at, r.workflow_name
            having coalesce(max(o.fetched_at), r.started_at) < now() - %(stall_after)s::interval
        """,
        parameters={"stall_after": "90 minutes"},
        key_columns=("run_id",),
    ),
    Expectation(
        key="planned-release-age",
        title="발행에 이르지 못한 release가 오래 쌓이지 않았다",
        what="수집은 했는데 발행까지 가지 못한 묶음이 하루 넘게 여러 개 쌓였습니다",
        impact="그 묶음에 든 공고가 화면에 나오지 않거나 옛 내용으로 보입니다",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        # 2026-09-10에 planned가 5일 동안 14건까지 쌓였는데 아무도 몰랐다. 세어보기 전에는 존재하지 않는
        # 사실이라 로그에도 오류 추적기에도 남지 않는다.
        sql="""
            select count(*) as stale_planned_releases,
                   min(as_of) as oldest_as_of
              from ingest.source_release
             where status = 'planned'
               and as_of < now() - %(allowed_age)s::interval
            having count(*) > %(allowed_count)s
        """,
        parameters={"allowed_age": "24 hours", "allowed_count": 2},
    ),
    Expectation(
        key="capture-freshness",
        title="열린 공고 수집이 멈추지 않았다",
        what="정시 수집(poll-open)이 45분 넘게 새로 시작하지 않았습니다",
        impact="새로 올라온 공고와 변경 내용이 화면에 나타나지 않습니다",
        # 정시 수집이 멈추면 새 공고가 화면에 없다. 사람이 지금 움직여야 하는 일이라 긴급이다.
        severity="critical",
        runbook="docs/operations/collection-runbook.md#44-재부팅컨트롤러-재시작이-남긴-semaphore-교착-풀기-2026-09-10-eat-129",
        # poll-open은 매일 24시간 10분마다 돈다(ADR 0133). 마지막 run이 45분보다 오래됐다면 회차 네 번이 통째로 건너뛰어졌다는
        # 뜻이다(2026-09-10 여섯 회차 누락). 성수기에 회차 하나가 45분을 넘겨 도는 동안에도 열린다(#907).
        sql=RUN_NOT_STARTED_SQL,
        parameters={"mode": "poll-open", "stall_after": "45 minutes"},
    ),
    Expectation(
        key="results-freshness",
        title="개찰 결과 수집이 멈추지 않았다",
        what="개찰 결과 수집(poll-results)이 45분 넘게 새로 시작하지 않았습니다",
        impact="낙찰 업체와 투찰 명단이 늦게 나타납니다. 새 공고 수집도 상태가 바뀐 공고를 다시 부르므로 결과가 아예 빠지지는 않습니다",
        # 회차가 실패하면 `cron-workflow`가 알리지만, 회차가 아예 만들어지지 않으면(앞 회차가 매달린 Forbid, 멈춘 예약) 실패도
        # 없다. poll-open이 결과를 늦게라도 받으므로 긴급이 아니다. 회차 하나는 성수기에도 1분 안팎이라(#907) 45분은 여유가 크다.
        runbook="docs/operations/collection-runbook.md#44-재부팅컨트롤러-재시작이-남긴-semaphore-교착-풀기-2026-09-10-eat-129",
        sql=RUN_NOT_STARTED_SQL,
        parameters={"mode": "poll-results", "stall_after": "45 minutes"},
    ),
    Expectation(
        key="productive-freshness",
        title="정해진 시간대의 수집이 공고를 실제로 낸다",
        what="수집 회차는 돌고 있는데 정해 둔 시간 넘게 공고를 하나도 가져오지 못했습니다. 바뀐 공고만 부르는 수집이면 eaT 목록도 그대로입니다",
        impact="회차는 성공으로 끝나도 새 공고와 변경 내용이 화면에 들어오지 않습니다",
        # 회차가 '성공'해도 데이터가 정상이라는 뜻은 아니다(방법론 §4-1 원칙 5). capture-freshness는 회차가
        # 시작됐는지만 봐서, 소스가 빈 목록이나 낡은 목록만 돌려주는 조용한 실패를 못 본다.
        # 그래서 신선도를 "공고가 실제로 나온 회차"로 따로 잰다(#549).
        #
        # 기준(기준 시간·빈 회차 수·판정 창)은 코드가 아니라 `ingest.collection_source` 행이 소유한다(#551). 관제 화면이
        # 같은 행을 읽어 같은 판정을 보여 주므로, 값을 여기 적으면 두 벌이 된다. 행마다 근거 실측이 함께 있다.
        # 빈 회차 수 조건은 "회차 자체가 없는 공백"(capture-freshness 몫)과 겹쳐 울리지 않게 하려는 것이다.
        #
        # 바뀐 것만 가져오는 모드(`min_items = 0`인 poll-open)는 상세 0건이 정상이다. 마감 전에 투찰 수만 바뀐 공고는 상세를 부르지
        # 않으므로(ADR 0136) 낮에도 0건이 이어진다. 그래서 이 모드는 목록 원본이 앞 회차와 달라졌으면 살아 있는 회차로 친다. 평일
        # 낮에는 투찰 수가 늘 움직여 목록이 회차마다 달라지고, 소스가 같은 목록만 돌려주면 그대로다(2026-09 운영 275회차에서 확인).
        # 앞 회차와 견주려고 마지막으로 공고를 낸 회차부터 센다. 전량을 부르는 모드는 목록이 달라져도 0건이면 고장이라 넣지 않는다.
        # 목록 관측은 발견 run의 것이고 발행되는 것은 상세 run이라, 둘을 묶는 release로 잇는다.
        severity="critical",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        sql="""
            with fetching as (
                select s.source, s.mode, s.min_items, s.productive_stale_after_minutes, s.productive_stale_min_runs,
                       s.rule_version,
                       (select max(r.started_at)
                          from ingest.run r
                         where r.mode = s.mode and r.status = 'published' and r.expected_count > 0) as last_fetched_at
                  from ingest.collection_source s
                 where s.productive_stale_after_minutes is not null
                   and (not s.judge_weekdays_only
                        or extract(isodow from now() at time zone 'Asia/Seoul') <= 5)
                   and (s.judge_start_hour is null
                        or extract(hour from now() at time zone 'Asia/Seoul')
                           between s.judge_start_hour and s.judge_end_hour)
            ),
            listed as (
                select r.mode, r.run_id, r.started_at,
                       string_agg(distinct o.content_sha256, ',' order by o.content_sha256) as list_digest
                  from fetching f
                  join ingest.run r
                    on r.mode = f.mode and r.status = 'published'
                   and r.started_at >= coalesce(f.last_fetched_at, '-infinity'::timestamptz)
                  join ingest.source_release_run member on member.run_id = r.run_id
                  join ingest.source_release_observation kept on kept.source_release_id = member.source_release_id
                  join ingest.raw_observation o
                    on o.observation_id = kept.observation_id and o.endpoint = 'bid-list'
                 where f.min_items = 0
                 group by r.mode, r.run_id, r.started_at
            ),
            moved as (
                select c.mode, max(c.started_at) as last_moved_at
                  from (select l.mode, l.started_at, l.list_digest,
                               lag(l.list_digest) over (partition by l.mode order by l.started_at, l.run_id) as before
                          from listed l) c
                 where c.list_digest <> c.before
                 group by c.mode
            ),
            judged as (
                select f.*, greatest(f.last_fetched_at, m.last_moved_at) as last_productive_at
                  from fetching f
                  left join moved m on m.mode = f.mode
            )
            select j.mode, j.last_productive_at, j.last_fetched_at, j.rule_version,
                   (select count(*)
                      from ingest.run r
                     where r.mode = j.mode and r.status = 'published'
                       and r.started_at > coalesce(j.last_productive_at, '-infinity'::timestamptz)) as empty_runs_since
              from judged j
             where (j.last_productive_at is null
                    or j.last_productive_at < now() - make_interval(mins => j.productive_stale_after_minutes))
               and (select count(*)
                      from ingest.run r
                     where r.mode = j.mode and r.status = 'published'
                       and r.started_at > coalesce(j.last_productive_at, '-infinity'::timestamptz))
                   >= j.productive_stale_min_runs
             order by j.mode
        """,
        parameters={},
        key_columns=("mode",),
    ),
    Expectation(
        key="zero-yield-run",
        title="늘 공고를 내는 회차가 정해 둔 건수보다 적게 발행하지 않는다",
        what="평소 수백 건을 가져오던 수집 회차가 0건(또는 기준 미만)으로 '성공'했습니다",
        impact="그 회차가 맡은 공고(밤 대조·과거 공고·재처리)가 화면과 분석에 반영되지 않았습니다",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        # 방법론 R1(0건 성공). 모드마다 0건의 뜻이 달라 최소 건수를 `ingest.collection_source.min_items`가 정한다(#551).
        # 0이면 0건이 정상인 모드라 보지 않는다(바뀐 것만 가져오는 poll-open·poll-results).
        # 마지막 발행 회차 하나만 본다 — 다음 생산적 발행이 오면 저절로 닫힌다(회복이 곧 증명).
        # 한 번이라도 즉시 연다(방법론 알림 3단: 0건은 연속 조건 없이).
        sql="""
            select latest.mode, latest.run_id, latest.workflow_name, latest.started_at,
                   latest.expected_count, s.min_items, s.rule_version
              from ingest.collection_source s
              join lateral (
                  select r.mode, r.run_id, r.workflow_name, r.started_at, r.expected_count
                    from ingest.run r
                   where r.mode = s.mode and r.status = 'published'
                   order by r.started_at desc
                   limit 1
              ) latest on true
             where s.min_items > 0 and latest.expected_count < s.min_items
             order by latest.mode
        """,
        parameters={},
        key_columns=("mode",),
    ),
    Expectation(
        key="source-hold",
        title="소스가 우리를 막아 정시 수집이 보류 중이다",
        what="eaT가 우리 요청을 막아 정시 수집이 eaT를 부르지 않고 쉬는 중입니다",
        impact="보류가 풀릴 때까지 새 공고와 변경 내용이 화면에 들어오지 않습니다",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        # 열린 보류는 그 자체가 사고다 — 소스가 우리를 막고 있고 정시 수집이 소스를 부르지 않고 있다
        # (ADR 0055 결정 4). 보류가 풀리면 해소되고, 하루 상한에 닿아 있으면 매시 재알림이 그 사실을 든다.
        severity="critical",
        sql="""
            select source, reason, detail, held_at, release_after
              from ingest.source_hold
             where released_at is null and release_after > now()
             order by release_after desc
        """,
        parameters={},
        key_columns=("source",),
    ),
    Expectation(
        key="mart-reap-lag",
        title="회수 시한이 하루 넘게 지난 mart build의 행이 아직 남아 있다",
        what="지난 분석 결과를 지우는 정리 작업이 하루 넘게 밀려 옛 행이 남아 있습니다",
        impact="화면은 그대로지만 DB 디스크가 계속 찹니다. 오래 두면 디스크가 가득 차 전부 멈춥니다",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        # 회수는 매시간이다(EAT-303, 처음에는 매일 04:30 — EAT-254). 시한을 하루 넘긴 행이 남아 있으면 그 회차가 돌지
        # 않았거나 죽은 것이고, 그 사실을 디스크가 차서 아는 것은 너무 늦다 — 2026-09-16 실측 20GB 중
        # 활성 build는 셋이었다.
        #
        # **왜 build마다 묻지 않고 행이 있는 build를 먼저 뽑는가.** 이전 판은 시한 넘긴 build 하나하나를
        # 세 표에 `exists`로 물었고 "build당 index 탐색 하나라 싸다"고 적었다. 2026-09-20 운영에서 한 회차가
        # **766초** 걸렸다. win_rate 표가 3,200만 행인데 행이 있는 build는 27개뿐이라 planner가 build당
        # 약 120만 행을 추정하고 seq scan을 골랐다 — 행이 있으면 첫 페이지에서 끝나지만, 이 질의가 묻는
        # 974개 중 947개는 행이 **없어서** "없음"을 증명하려고 3,200만 행을 통째로 947번 훑었다. 게다가
        # 그중 607개는 애초에 다른 표 소속이라 물을 이유가 없었다.
        #
        # 그래서 뒤집는다. 각 표에서 **행이 있는 build_id를** 선두 열 index로 건너뛰며 뽑는다(표마다
        # build 수만큼의 index 탐색). 그 집합과 시한 넘긴 build를 대조한다. 같은 운영 자료에서 104ms다.
        # 여전히 실제 행을 본다 — 회수가 "지웠다"고 적는 대신 행이 정말 남았는지를 묻는 것이 이 기대의 값이다.
        sql="""
            with recursive
              ors as (
                (select build_id from mart.org_round_summary order by build_id limit 1)
                union all
                select (select r.build_id from mart.org_round_summary r
                         where r.build_id > p.build_id order by r.build_id limit 1)
                  from ors p where p.build_id is not null
              ),
              wrd as (
                (select build_id from mart.win_rate_distribution_monthly order by build_id limit 1)
                union all
                select (select r.build_id from mart.win_rate_distribution_monthly r
                         where r.build_id > p.build_id order by r.build_id limit 1)
                  from wrd p where p.build_id is not null
              ),
              oas as (
                (select build_id from mart.open_auction_snapshot order by build_id limit 1)
                union all
                select (select r.build_id from mart.open_auction_snapshot r
                         where r.build_id > p.build_id order by r.build_id limit 1)
                  from oas p where p.build_id is not null
              ),
              present as (
                select build_id from ors where build_id is not null
                union select build_id from wrd where build_id is not null
                union select build_id from oas where build_id is not null
              )
            select b.mart_name, count(*) as builds,
                   min(b.retain_until) as oldest_retain_until
              from mart.build b
              join present p on p.build_id = b.build_id
             where b.status = 'superseded'
               and b.retain_until < now() - interval '1 day'
             group by b.mart_name
             order by b.mart_name
        """,
        parameters={},
        key_columns=("mart_name",),
    ),
    Expectation(
        key="value-check-target-waiting",
        title="확인 대상과 값을 받는 업체가 대상 수에 맞춘 시간 안에 성적에 오른다",
        what="확인 대상이나 값을 받는 업체의 지난 12달 성적이 제때 계산되지 않았습니다",
        impact="운영 성적 화면에 그 업체의 새 성적이 나오지 않고, 값을 받는 업체는 값 방식을 고를 성적이 없거나 옛것입니다",
        runbook="docs/operations/value-check-replay.md#대기-줄이-30분-넘게-남을-때",
        # 재생 예약은 5분마다 업체 하나를 집는다(ADR 0090 결정 8). 그래서 사업장 여럿을 한꺼번에 등록하면 뒤 업체는 고장이 없어도 30분을
        # 넘긴다(#1323). 대상은 재생이 읽는 것과 같은 두 갈래
        # (운영자 확인 대상 + 값 받는 등록 업체, ADR 0123 결정 2)다 — 확인 대상만 보면 고객 업체의 실패가 조용히 지나간다(#1308).
        # 세 경우에 울린다.
        #   1. 대상이 된 지 30분이 지나도 활성 성적에 없고, 차례를 기다리는 중이라고 볼 수 없다. 셋 중 하나다.
        #      가. 넣은 뒤의 계산이 실패했다. 일시 오류는 곧 다시 계산하므로 마지막 실행에서 30분을 더 기다린다.
        #      나. 30분 안에 시작해 결론(성공·실패)이 난 계산이 어느 업체에도 없다: 예약이 멈췄거나 mart 자물쇠를 오래 못 잡았거나, 맨 앞
        #          업체에서 회차가 죽기를 되풀이한다. 업체 수와 상관없이 잡는다. 죽은 회차는 시작 시각만 새로 남기므로 세지 않는다.
        #          업체마다 마지막 실행만 보면 다시 계산 중인 업체의 방금 난 결론이 가려지므로 모든 계산을 본다.
        #      다. 줄은 움직이는데 30분에 대상 업체 하나마다 10분을 더한 시간도 넘겼다: 이 업체만 집히지 않는다. 10분은 회차 두 칸이다 —
        #          앞 회차가 5분을 넘기면 다음 칸을 건너뛴다(concurrencyPolicy Forbid).
        #   2. 활성 성적은 있는데 그 뒤의 다시 계산이 실패한 채 30분이 지났다: 달이 넘어간 계산이 멈춰 옛 성적이 남았다. 일시 오류로 곧
        #      다시 계산될 것은 마지막 실행이 30분보다 새것이라 울리지 않는다. 지금 고른 기간보다 긴 기간을 계산하다 실패한 것은 뺀다 —
        #      운영자가 긴 기간을 거두었으면 할 일이 없다.
        #   3. 달이 넘어간 지 하루가 지나도 끝 달이 지난 달이 아니다. 첫날은 업체를 5분에 하나씩 다시 매기므로 기다린다.
        # 마지막 계산 build의 상태와 실패 분류를 함께 실어 가른다.
        sql="""
            with target as (
              select supplier_party_id, max(since) as target_since, max(period_months) as period_months
                from (select supplier_party_id, added_at as since, period_months
                        from app.value_check_target
                       where removed_at is null
                      union all
                      select supplier_party_id, target_since, 12
                        from app.learned_pick_value_target) source
               group by supplier_party_id
            ),
            active as (
              select s.supplier_party_id, s.computed_in_build_id, s.to_month_kst
                from mart.value_model_score_target s
                join mart.build b on b.build_id = s.build_id
               where b.mart_name = 'value_model_score' and b.status = 'active'
            ),
            last_run as (
              select distinct on (s.supplier_party_id) s.supplier_party_id, b.build_id, b.status, b.started_at,
                     b.failure_category, s.from_month_kst, s.to_month_kst
                from mart.value_model_score_target s
                join mart.build b on b.build_id = s.build_id
               where s.computed_in_build_id = s.build_id
               order by s.supplier_party_id, s.build_id desc
            ),
            queue as (
              select (select max(b.started_at) from mart.build b
                       where b.mart_name = 'value_model_score' and b.status not in ('building', 'verified')
                         and exists (select 1 from mart.value_model_score_target s
                                      where s.build_id = b.build_id and s.computed_in_build_id = b.build_id)) as last_concluded_at,
                     (select count(*) from target) * interval '10 minutes' as turn_allowance
            )
            select t.supplier_party_id, t.target_since,
                   coalesce(r.status, 'never-picked') as last_run_status,
                   r.failure_category as last_failure_category,
                   a.to_month_kst as scored_to_month
              from target t
              left join active a on a.supplier_party_id = t.supplier_party_id
              left join last_run r on r.supplier_party_id = t.supplier_party_id
             cross join queue q
             where (a.supplier_party_id is null and t.target_since < now() - interval '30 minutes'
                    and ((r.status = 'failed' and r.started_at >= t.target_since
                          and (r.failure_category is distinct from 'TRANSIENT_NETWORK' or r.started_at < now() - interval '30 minutes'))
                         or q.last_concluded_at is null
                         or q.last_concluded_at < now() - interval '30 minutes'
                         or t.target_since < now() - interval '30 minutes' - q.turn_allowance))
                or (r.status = 'failed' and r.build_id > a.computed_in_build_id
                    and r.from_month_kst >= r.to_month_kst - (t.period_months - 1) * interval '1 month'
                    and r.started_at < now() - interval '30 minutes')
                or a.to_month_kst < (date_trunc('month', (now() at time zone 'Asia/Seoul') - interval '1 day')
                                     - interval '1 month')::date
             order by t.target_since, t.supplier_party_id
        """,
        parameters={},
        key_columns=("supplier_party_id",),
    ),
    Expectation(
        key="value-check-drop-stuck",
        title="대상에서 뺀 업체가 성적에서 30분 안에 빠진다",
        what="성적 대상이 아닌 업체를 성적에서 빼는 일이 실패해 멈췄습니다",
        impact="운영 성적 화면에 뺀 업체의 옛 성적이 남아 있습니다. 고객에게 주는 값에는 영향이 없습니다",
        runbook="docs/operations/value-check-replay.md#대기-줄이-30분-넘게-남을-때",
        # 빼기만 하는 회차도 일시 오류만 세 번까지 다시 하고 멈춘다. 멈춘 뒤의 회차는 건너뜀으로 성공하므로 예약 실패 알림이 닫힌다.
        # 그래서 남은 줄을 여기서 본다(#1308). 어떤 업체든 새로 계산한 회차가 성공하면 함께 빠져 닫힌다.
        sql="""
            with active as (
              select build_id from mart.build where mart_name = 'value_model_score' and status = 'active'
            ),
            drop_failure as (
              select b.build_id, b.status, b.failure_category, b.started_at
                from mart.build b
               where b.mart_name = 'value_model_score' and b.status = 'failed'
                 and b.build_id > (select build_id from active)
                 and not exists (select 1 from mart.value_model_score_target s where s.build_id = b.build_id and s.computed_in_build_id = b.build_id)
               order by b.build_id desc
               limit 1
            )
            select s.supplier_party_id, f.status as last_run_status, f.failure_category as last_failure_category
              from mart.value_model_score_target s
              join active a on a.build_id = s.build_id
              join drop_failure f on f.started_at < now() - interval '30 minutes'
             where not exists (select 1 from app.value_check_target t
                                where t.supplier_party_id = s.supplier_party_id and t.removed_at is null)
               and not exists (select 1 from app.learned_pick_value_target v
                                where v.supplier_party_id = s.supplier_party_id)
             order by s.supplier_party_id
        """,
        parameters={},
        key_columns=("supplier_party_id",),
    ),
    Expectation(
        key="failed-publication-window",
        title="발행이 실패한 백필 창이 replay를 기다리고 있다",
        what="과거 공고 한 달 치 묶음의 발행이 실패해 다시 돌리기를 기다리고 있습니다",
        impact="그 달의 과거 공고가 화면과 분석에서 빠져 있습니다. 백필은 이 달을 건너뛰고 다음으로 넘어갑니다",
        runbook="docs/operations/collection-runbook.md#4-capturenormalize-단계가-죽은-실행-복구-2026-09-10-eat-122",
        # 전진은 이런 창을 조용히 건너뛴다(ADR 0053 결정 3). 건너뛴다는 사실은 사람이 알아야 하고, 파서를
        # 고쳐 replay가 성공해 창이 완결될 때까지 열려 있는 것이 맞다. 창마다 위반 하나다.
        # 전진이 보는 달 전체 창만 본다(MONTH_WINDOW_PREDICATE).
        sql=f"""
            select window_start, window_end, failed_publications, published_ids, discovered_ids
              from ingest.backfill_coverage
             where failed_publications > 0 and not is_complete
               and ({MONTH_WINDOW_PREDICATE})
             order by window_start desc
        """,
        parameters={},
        key_columns=("window_start",),
    ),
    Expectation(
        key="stale-validated-publication",
        title="검증을 통과한 발행이 project 없이 멈춰 있지 않다",
        what="검사를 통과한 발행이 화면 반영 단계 없이 멈춰 있습니다",
        impact="그 기간 공고가 검사까지 끝났는데도 화면에 나오지 않습니다",
        runbook="docs/operations/collection-runbook.md#1-실패한-publication을-재캡처-없이-다시-발행하기-2026-09-07-eat-94",
        # 검증 뒤 project pod가 결론 없이 죽으면 publication은 failed가 아니라 validated로 남는다. failed만
        # 보는 기대에는 이 창이 보이지 않았다 — 2026-09 daily-reconcile 두 창이 core.organization 교착으로
        # 그렇게 멈췄고 사람이 prod를 뒤져서야 알았다(EAT-296). replay-advance가 멈춘 창을 한 번 다시 시도하지만,
        # 그 시도가 성공해 창이 완결될 때까지는 사람이 알아야 한다. 창이 이미 다른 release로 채워졌으면 멈춘
        # publication은 진단 기록일 뿐이라 알리지 않는다. 임계는 replay 후보와 같은 값이다(replay_target).
        # 창을 달 전체로 좁히지 않는 이유: 멈춘 두 창이 daily-reconcile의 이레 창이었다. 회차 묶음으로 반영 중
        # (`projecting`)인 발행은 마지막 묶음 커밋 뒤 진행이 끊긴 것을 같은 멈춤으로 본다(ADR 0084 결정 1).
        #
        # **멈춘 발행의 공고가 이미 core에 반영됐으면 알리지 않는다.** 창 완결(`backfill_coverage`)은 같은 창 요청의
        # release만 세므로, 이레 창처럼 다시 같은 창으로 수집되지 않는 창은 공고가 전부 다른 수집으로 들어온 뒤에도
        # 영영 미완결이다. 2026-10-02 daily-reconcile ac5f7271이 그렇게 두 달 열려 있었다 — 공고 2,461건 중 2,458건은
        # core 최신 판이 더 새 관측이었고, 남은 3건은 core 최신 판과 정규화 내용이 같았다(2026-12-09 운영 확인, #388).
        # 그래서 공고마다 "core 최신 판이 멈춘 관측보다 새것이거나, 내용이 같다"를 묻고 하나라도 아니면 알린다.
        # 판이 내용이 바뀔 때만 생기므로(같은 내용은 새 판을 만들지 않는다) 시각만 보면 3건 같은 거짓 경보가 남는다.
        # 후보가 6시간 넘게 validated인 발행뿐이라 공고별 조회는 그 발행의 관측 수만큼이다(운영 2,461건에 0.2초).
        sql="""
            with window_release as (
                select distinct u.request_params ->> 'P_BID_BGNG_DT' as window_start,
                       u.request_params ->> 'P_BID_END_DT' as window_end,
                       sr.source_release_id
                  from ingest.request_unit u
                  join ingest.source_release_run sr on sr.run_id = u.run_id
                 where u.endpoint = 'bid-list'
                   and u.request_params ? 'P_BID_BGNG_DT'
                   and u.request_params ? 'P_BID_END_DT'
            )
            select p.publication_id::text as publication_id,
                   r.mode as mode,
                   w.window_start as window_start,
                   w.window_end as window_end,
                   p.validated_at as validated_at
              from window_release w
              join ingest.source_release_run sr on sr.source_release_id = w.source_release_id
              join ingest.publication p on p.run_id = sr.run_id
              join ingest.run r on r.run_id = p.run_id
              join ingest.backfill_coverage c
                on c.window_start = w.window_start and c.window_end = w.window_end
             where ((p.status = 'validated'
                     and p.validated_at < now() - %(stall_after)s::interval)
                    or (p.status = 'projecting'
                        and p.projection_progressed_at
                            < now() - %(projecting_stall_after)s::interval))
               and not c.is_complete
               and exists (
                     select 1
                       from ingest.request_unit u
                       join ingest.raw_observation o on o.request_unit_id = u.request_unit_id
                       left join ingest.normalized_record staged
                         on staged.observation_id = o.observation_id
                      where u.run_id = p.run_id
                        and u.endpoint = 'bid-detail'
                        and not exists (
                              select 1
                                from core.auction_attempt a
                                join lateral (
                                       select r.observation_id, r.normalized_record_id
                                         from core.auction_revision r
                                        where r.auction_attempt_id = a.auction_attempt_id
                                        order by r.observation_id desc, r.auction_revision_id desc
                                        limit 1
                                     ) latest on true
                                join ingest.normalized_record current
                                  on current.normalized_record_id = latest.normalized_record_id
                               where a.source_system = %(source_system)s
                                 and a.external_bid_id = u.request_params ->> 'ELCTRN_BID_ID'
                                 and (latest.observation_id >= o.observation_id
                                      or (staged.normalized_record_id is not null
                                          and current.record_type = staged.record_type
                                          and current.normalized_payload = staged.normalized_payload))
                            )
                   )
             order by p.validated_at, p.publication_id
        """,
        parameters={
            "stall_after": STALLED_VALIDATED_AFTER,
            "projecting_stall_after": STALLED_PROJECTING_AFTER,
            "source_system": "eat",
        },
        key_columns=("publication_id",),
    ),
    Expectation(
        key="unresolved-exclusion",
        title="발행에서 뺀 공고가 아직 어느 revision도 얻지 못했다",
        what="발행에서 뺀 공고가 아직 어느 판으로도 채워지지 않았습니다",
        impact="빠진 공고 몇 건이 화면과 분석에서 보이지 않습니다. 나머지 공고는 정상으로 보입니다",
        runbook="docs/operations/collection-runbook.md#410-발행에서-뺀-공고가-남아-있다--unresolved-exclusion-2026-09-29-eat-294-adr-0061",
        # 레코드 범위의 위반은 창 전체를 막지 않고 원장의 제외로 빠진다(ADR 0061). 그 대가로 공개 뷰에 알려진
        # 구멍이 생기고, 구멍은 이름이 붙어 있을 때만 허용된다 — 전진은 그런 창을 정산된 것으로 보고 다시 받지
        # 않으므로 이 기대가 열려 있지 않으면 구멍이 조용히 굳는다. 계약을 고친 뒤 replay가 채우면 해소된다.
        #
        # 달 전체 창만 보지 않는 이유: 실시간 창의 제외도 같은 구멍이다. `failed-publication-window`가 하루 창을
        # 빼는 까닭은 완결이 회차마다 오가서인데, 미해소 제외 수는 replay가 채우기 전에는 줄지 않으므로 여기서는
        # 열림·해소가 오가지 않는다. 같은 시작일의 하루 창과 달 창이 한 key로 접히지 않게 끝일도 key에 넣는다.
        # 심각도는 normal이라 아침 요약에 실린다(ADR 0054 결정 1) — 공개된 99.96%는 이미 보이고 있다.
        sql="""
            select window_start, window_end, unresolved_exclusions, excluded_ids,
                   published_ids, discovered_ids
              from ingest.backfill_coverage
             where unresolved_exclusions > 0
             order by window_start desc, window_end desc
        """,
        parameters={},
        key_columns=("window_start", "window_end"),
    ),
    Expectation(
        key="item-vocabulary-gap",
        title="활성 mart build의 품목 라벨이 전부 어휘 안에 있다",
        what="품목 이름에 우리가 모르는 낱말이 나타났습니다",
        impact="그 품목이 화면에서 '품목 미상'으로 보이고 품목 필터에서 빠집니다",
        runbook="docs/operations/collection-runbook.md#49-품목-라벨에-어휘-밖-낱말이-나타났다--item-vocabulary-gap-2026-09-17-eat-255",
        # 어휘 밖 조각은 다리 행 없이 `품목 미상`이 된다. 전수 실측(2026-09-16)에서 0이었으므로 하나라도
        # 생기면 원천이 낱말을 늘린 것이고, 시드에 원자를 더해 재빌드하기 전까지 화면이 그만큼 틀린다(EAT-255).
        # mart·조각마다 위반 하나다 — 새 조각이 나타나면 이미 열린 위반에 가려지지 않는다. 스냅샷과 회차 요약이
        # 같은 규칙으로 다리표를 채우므로(EAT-256) 둘 다 본다.
        sql="""
            select build.mart_name, gap.fragment, gap.row_count, gap.build_id
              from mart.build_vocabulary_gap gap
              join mart.build build on build.build_id = gap.build_id
             where build.mart_name in ('open_auction_snapshot', 'org_round_summary')
               and build.status = 'active'
               and gap.scheme_namespace = %(namespace)s
             order by build.mart_name, gap.row_count desc, gap.fragment
        """,
        parameters={"namespace": "eatbid:auction-item"},
        key_columns=("mart_name", "fragment"),
    ),
    Expectation(
        key="learned-pick-value-lag",
        title="학습 맞춤 값 build가 지난 예약 회차의 입력을 반영했다",
        what="학습 맞춤 값 계산이 지난 저녁 회차에 새로 들어온 공고·값 받는 업체·모형을 반영하지 못했습니다",
        impact=(
            "이용권 계정의 값 받는 업체가 넣을 공고 화면에서 새 공고에 학습 맞춤 값을 못 받고 지금 계산식 값으로 물러섭니다. "
            "옛 값은 공고 내용이 그대로인 곳에만 남습니다"
        ),
        runbook="docs/operations/collection-runbook.md#412-학습-맞춤-값이-지난-회차를-반영하지-못했다--learned-pick-value-lag-2026-12-06-256-adr-0076",
        # ADR 0076 결정 4의 둘째 운영 기대다. "값 build가 하루 넘게 안 바뀜"으로 재지 않는다 — 값 build는 입력(발행·
        # 모형·대상 업체 집합)이 같으면 새로 만들지 않고 성공하므로(#255), 발행이 없는 날에는 정상인데도 울린다.
        # 대신 "가장 최근에 지난 예약 회차가 보았어야 할 입력"과 활성 값 build를 견준다.
        # - 회차 시각은 CronWorkflow `eatbid-learned-pick-values`의 17:10·21:10 KST다. 회차가 mutex를 기다리고 계산할
        #   여유로 `grace`를 둔다. 그 workflow의 실행 상한(activeDeadlineSeconds 7200)과 같은 2시간이다 — 그보다
        #   늦으면 그 회차는 이미 실패로 끝났다.
        # - 대상은 값 계산 대상 view(`app.learned_pick_value_target`, 이용권 계정에 등록된 업체 전부, #827) 가운데 지금 자리가 있는
        #   계정의 업체다. 값 계산이 고르는 것과 같은 문장(`seat_target`, ADR 0156 결정 14)을 읽는다. 옛 업체별 스위치
        #   (`app.learned_pick_enablement`)는 읽지 않는다 — 값은 이용권만으로 나가므로 스위치 줄이 없는 계정이 감시에서
        #   빠지면 안 된다(ADR 0090 결정 10, #628). view는 질의 시각으로 만들어 이력이 없으므로, 회차 시각에 대상이었는지는
        #   `seated_since`(그 줄을 바꿀 수 있는 사건과 자리에 든 일 중 가장 늦은 시각)가 회차보다 이른지로 가늠한다.
        # - 회차 전부터 대상이던 업체와 활성 모형이 있었을 때만 본다. 회차 뒤에 생긴 대상은 다음 회차의 몫이다.
        # - 활성 값 build가 없거나, 그 build의 입력 발행이 회차 전 최신 발행보다 이르거나, build가 회차 전 마지막
        #   모형 활성화보다 먼저 물렸거나, 회차 전부터 대상이던 업체가 활성 build의 업체 기록(`mart.learned_pick_value_firm`,
        #   값을 만들었든 기억이 모자라 건너뛰었든 대상으로 받은 업체)에 없으면 위반이다. 대상 변화는 시각이 아니라 집합으로
        #   견준다 — build는 대상이 같으면 새로 물리지 않으므로, 이용권 연장처럼 대상이 그대로인 변경을 시각으로 견주면 거짓 경보다.
        #   대상에서 빠진 업체(이용권 끝)는 보지 않는다. 남은 값은 서버가 이용권으로 막으므로 고객에게 닿지 않는다.
        # - **replay 발행은 회차 시각보다 실행 상한(`replay_deadline`) 넘게 앞선 것만 기대한다.** replay run은 발행 시각
        #   (`activated_at`)을 실행을 시작한 시각으로 남긴다 — 2026-12-08 15:25 replay는 실제로 15:26~16:43에 돌았는데
        #   15:25:07로 적혔다(#391). 그래서 회차 직전 시각이 찍힌 replay 발행이 회차 때는 아직 커밋 전이라 보이지 않을
        #   수 있다. 값 build는 그때 보이는 최신 발행을 바르게 골랐는데, 나중에 이 질의가 그 replay를 "회차 전에 있었다"고
        #   읽어 2026-12-09에 거짓 경보를 냈다(missed_slot 12-08 12:10 UTC, replay 3ef2a639 11:25:08, #388). 실행 상한
        #   (`infra/base/workflows/replay-advance.yaml`의 activeDeadlineSeconds, 8시간)보다 앞서 시작한 replay는 회차
        #   전에 커밋됐거나 실패했다. 값 build의 입력 선택(mart/history_schedule.py)은 replay도 고르므로 replay를
        #   통째로 빼지 않는다 — 파서를 고친 replay는 열린 공고 내용을 바꿀 수 있고, 그것을 놓친 회차는 여전히 잡는다.
        #   지금 replay-advance는 원문 오기로 못 푸는 제외 창을 같은 지문으로 다시 발행할 뿐이다(#389).
        # 기준 시각 `at`은 운영에서 비워 `now()`를 쓴다. 시험이 회차 시각을 고정하려고 넣는 자리다.
        # 심각도는 normal이다. 값이 밀려도 서버가 지금 계산식으로 물러서므로 화면은 비지 않고, 밤 회차(21:10)의
        # 위반은 23:10에야 열려 그 밤에 사람이 움직이기 어렵다. 아침 요약에서 보고 낮에 손으로 다시 돌린다.
        sql=f"""
            with base as (
                select coalesce(%(at)s::timestamptz, now()) as at_time
            ),
            slot as (
                select max(slots.slot_at) as slot_at
                  from base
                 cross join lateral (
                    select (date_trunc('day', base.at_time at time zone 'Asia/Seoul')
                            + day_offset + slot_time) at time zone 'Asia/Seoul' as slot_at
                      from unnest(array[interval '-1 day', interval '0 day']) as day_offset,
                           unnest(%(slot_times)s::interval[]) as slot_time
                 ) slots
                 where slots.slot_at <= base.at_time - %(grace)s::interval
            ),
            expected as (
                select p.publication_id, p.activated_at
                  from ingest.publication p
                  join ingest.run r on r.run_id = p.run_id
                 cross join slot
                 where p.status = 'published'
                   and p.activated_at < slot.slot_at
                   and (r.mode <> 'replay'
                        or p.activated_at < slot.slot_at - %(replay_deadline)s::interval)
                 order by p.activated_at desc, p.publication_id desc
                 limit 1
            ),
            current_value as (
                select b.build_id, b.activated_at, input.activated_at as input_activated_at
                  from mart.build b
                  left join ingest.publication input on input.publication_id = b.publication_id
                 where b.mart_name = 'learned_pick_value'
                   and b.status = 'active'
                 order by b.build_id desc
                 limit 1
            ),
            changes as (
                select (select max(m.activated_at) from mart.build m
                         where m.mart_name = 'learned_pick_model' and m.status = 'active'
                           and m.activated_at < slot.slot_at) as changed_at
                  from slot
            ),
            due_target as (
                -- 회차 전부터 대상이던 업체다. 같은 업체가 두 계정의 대상이어도 값은 업체 단위다.
                select distinct t.supplier_party_id
                  from ({SEAT_TARGETS_SELECT}) t
                 cross join slot
                 where t.seated_since < slot.slot_at
            ),
            missing_target as (
                select count(*) as firm_count
                  from due_target d
                 where not exists (
                         select 1 from mart.learned_pick_value_firm f
                          join current_value on current_value.build_id = f.build_id
                          where f.supplier_party_id = d.supplier_party_id
                       )
            )
            select slot.slot_at as missed_slot,
                   expected.publication_id::text as expected_publication_id,
                   expected.activated_at as expected_published_at,
                   current_value.build_id as active_value_build_id,
                   current_value.activated_at as active_value_built_at
              from slot
              join expected on true
              join changes on true
              join missing_target on true
              left join current_value on true
             where exists (
                     select 1 from mart.build m
                      where m.mart_name = 'learned_pick_model' and m.status = 'active'
                        and m.activated_at < slot.slot_at
                   )
               and exists (select 1 from due_target)
               and (
                     current_value.build_id is null
                     or current_value.input_activated_at is null
                     or current_value.input_activated_at < expected.activated_at
                     or current_value.activated_at < changes.changed_at
                     or missing_target.firm_count > 0
                   )
        """,
        parameters={
            "at": None,
            "slot_times": ["17 hours 10 minutes", "21 hours 10 minutes"],
            "grace": "2 hours",
            "replay_deadline": REPLAY_DEADLINE,
        },
    ),
    Expectation(
        key="learned-pick-model-missing",
        title="그달 개찰 학습 맞춤 모형이 4일 09:00 KST까지 활성화됐다",
        what="이번 달 개찰 공고에 쓸 학습 맞춤 모형이 4일 아침까지 만들어지지 않았습니다",
        impact=(
            "그동안 올라온 공고의 학습 맞춤 값을 앞 달 모형으로 계산합니다. "
            "그렇게 만든 값은 이번 달 모형이 생긴 뒤에도 바뀌지 않습니다"
        ),
        runbook="docs/operations/collection-runbook.md#413-그달-학습-맞춤-모형이-없다--learned-pick-model-missing-2026-12-10-284-adr-0076",
        # ADR 0076 결정 4의 첫째 운영 기대다. 학습 예약은 매달 3일 03:10 KST이고 실행 상한이 6시간이라, 4일 09:00이면
        # 첫 회차와 손으로 한 번 다시 돌릴 여유가 지났다. 활성 모형 build의 개찰 달이 지금 서울 달이 아니면 위반이다 —
        # 모형 build는 한 번에 하나만 활성이므로(mart.build 활성 유일성) 지난달 모형이 남아 있어도 위반으로 읽힌다.
        # `first_month` 앞 달은 보지 않는다. 2026-12는 운영 학습 대신 연구 동결 모형을 손으로 올리는 달이다(2026-12 한시 보완).
        # 기준 시각 `at`은 운영에서 비워 `now()`를 쓴다. 시험이 시각을 고정하려고 넣는 자리다.
        # 심각도는 normal이다. 이번 달 모형이 없어도 앞 달 모형으로 값을 계속 만든다(ADR 0148 결정 2). 아침 요약에서 보고 손으로 돌린다.
        sql="""
            with base as (
                select coalesce(%(at)s::timestamptz, now()) as at_time
            ),
            month as (
                select date_trunc('month', base.at_time at time zone 'Asia/Seoul')::date as award_month,
                       (date_trunc('month', base.at_time at time zone 'Asia/Seoul') + %(due)s::interval)
                         at time zone 'Asia/Seoul' as due_at,
                       base.at_time
                  from base
            ),
            active as (
                select m.award_month_kst, m.trained_by, b.build_id
                  from mart.learned_pick_model m
                  join mart.build b on b.build_id = m.build_id
                 where b.mart_name = 'learned_pick_model' and b.status = 'active'
            )
            select month.award_month,
                   month.due_at,
                   active.award_month_kst as active_award_month,
                   active.build_id as active_model_build_id
              from month
              left join active on true
             where month.at_time >= month.due_at
               and month.award_month >= %(first_month)s::date
               and active.award_month_kst is distinct from month.award_month
        """,
        parameters={"at": None, "due": "3 days 9 hours", "first_month": "2027-01-01"},
    ),
    Expectation(
        key=AUCTION_E2E_SLO,
        title="지난 1시간 새 공고가 투찰 가능해진 뒤 10분(p95) 안에 화면과 값에 보였다",
        what="지난 1시간 새 공고가 투찰 가능해진 뒤 우리 화면이나 값에 보이기까지 10분(p95)을 넘겼습니다",
        impact=(
            "그 시간에 올라온 공고는 고객이 화면에서 늦게 보거나 값이 늦게 붙습니다. 마감이 가까운 공고일수록 "
            "넣을 시간이 줄어듭니다"
        ),
        runbook="docs/operations/collection-runbook.md#414-새-공고가-늦게-보인다--auction-e2e-slo-2026-12-11-634-adr-0115",
        # ADR 0115 결정 1·2의 SLO를 `monitoring.auction_latency` 하나로 잰다. 지금은 보고만 한다(normal, 아침·저녁 보고) —
        # 통지를 켜는 것은 #645다. 표본은 시작점이 선 공고(`pre-existing`·`outside-window`·`unknown`은 뺀다)이고, 끝은
        # 두 가지를 따로 잰다. "보임"은 처음 실린 열린 공고 스냅숏 build, "값"은 처음 실린 값 build다. 아직 안 보인 공고는
        # 지금 시각까지를 지연으로 센다 — 끝을 모른다고 빼면 가장 늦은 공고가 표본에서 사라진다.
        # 값 쪽은 "값 받는 사업장이 걸린 공고" view(결정 1)가 생기기 전이라 값 줄이 생긴 공고만 센다. 숫자 둘을 함께 싣는다.
        sql="""
            with base as (
                select coalesce(%(at)s::timestamptz, now()) as at_time
            ),
            sample as (
                select coalesce(latency.first_visible_at, base.at_time) - latency.start_at as visible_lag,
                       latency.first_valued_at - latency.start_at as valued_lag
                  from monitoring.auction_latency as latency
                  cross join base
                 where latency.start_at is not null
                   and latency.start_at >= base.at_time - %(window)s::interval
                   and latency.start_at <= base.at_time
            ),
            measured as (
                select count(*) as samples,
                       percentile_cont(0.95) within group (order by visible_lag) as visible_p95,
                       count(valued_lag) as valued_samples,
                       percentile_cont(0.95) within group (order by valued_lag) as valued_p95
                  from sample
            )
            select samples,
                   round(extract(epoch from visible_p95) / 60, 1) as visible_p95_minutes,
                   valued_samples,
                   round(extract(epoch from valued_p95) / 60, 1) as valued_p95_minutes
              from measured
             where samples > 0
               and (visible_p95 > %(target)s::interval or valued_p95 > %(target)s::interval)
        """,
        parameters={"at": None, "window": "1 hour", "target": "10 minutes"},
    ),
    *value_coverage_expectations(),
    value_deadline_expectation(),
)


def evaluate(
    run_query: QueryRunner,
    expectations: Sequence[Expectation] = EXPECTATIONS,
) -> list[Violation]:
    """각 기대를 평가해 위반만 돌려준다.

    질의 자체가 실패하면 그 사실을 위반으로 올린다. 검사가 조용히 죽는 것이 검사 없는 것보다 나쁘다.
    """
    violations: list[Violation] = []
    for expectation in expectations:
        try:
            rows = run_query(expectation.sql, expectation.parameters)
        except Exception as error:  # noqa: BLE001 - 어떤 실패든 사람에게 알린다
            violations.append(
                Violation(
                    key=f"{expectation.key}:check-failed",
                    title=f"기대 '{expectation.title}'를 평가하지 못했다",
                    runbook=expectation.runbook,
                    detail=f"{type(error).__name__}: {error}",
                    explanation=check_failed_explanation(expectation.title),
                )
            )
            continue
        for row in rows:
            violations.append(
                Violation(
                    key=_row_key(expectation, row),
                    title=expectation.title,
                    runbook=expectation.runbook,
                    detail=_detail(row),
                    severity=expectation.severity,
                    explanation=expectation.explanation(),
                )
            )
    return violations
