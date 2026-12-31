"""모듈 책임: DB·R2·eaT adapter 수명주기를 소유하고 실제 pipeline application을 조립한다."""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from functools import partial
from types import TracebackType
from typing import Any, Self
from uuid import UUID

import httpx
import psycopg
from psycopg.rows import dict_row

from eatbid.cache_revalidation import (
    WebCacheTarget,
    all_auctions_scope,
    mart_scope,
    revalidate_web_cache,
)
from eatbid.config import ApplicationSettings
from eatbid.core.build_identity import validate_build_sha
from eatbid.core.postgres_repository import PsycopgCanonicalProjectionRepository
from eatbid.core.reserve_price_backfill import (
    backfill_reserve_price_draws,
    opened_from_label,
)
from eatbid.failures.errors import PublicationFailedError, SourceThrottledError
from eatbid.failures.report import ApplicationConfigurationError
from eatbid.ingest.models import CaptureRequest
from eatbid.ingest.postgres_first_seen import PsycopgFirstSeenRecorder
from eatbid.ingest.postgres_hold_repository import PsycopgSourceHoldRepository
from eatbid.ingest.postgres_normalization_repository import (
    PsycopgNormalizationRepository,
)
from eatbid.ingest.postgres_publication_repository import PsycopgPublicationRepository
from eatbid.ingest.postgres_release_repository import PsycopgSourceReleaseRepository
from eatbid.ingest.postgres_replay_repository import PsycopgReplayRunRepository
from eatbid.ingest.postgres_repository import PsycopgObservationRepository
from eatbid.ingest.postgres_run_closure import (
    close_projection_run,
)
from eatbid.ingest.postgres_run_closure import (
    # 같은 이름의 메서드가 아래에 있다. Python은 method 안에서 class namespace를 건너뛰므로 그냥 써도
    # 맞게 풀리지만, 읽는 사람이 재귀로 오해할 자리라 별칭을 준다.
    close_stalled_run as close_stalled_run_in,
)
from eatbid.ingest.postgres_watch import PsycopgWatchRepository, WatchTick
from eatbid.ingest.release_repository import SourceReleaseRepositoryError
from eatbid.kubernetes_api import InClusterApi
from eatbid.learned_pick.store import PsycopgLearnedPickStore
from eatbid.mart.build_marts import (
    build_marts,
    resolve_marts,
)
from eatbid.mart.eligibility_round import fill_eligibility_round
from eatbid.mart.firm_round import fill_firm_round_entry
from eatbid.mart.history_schedule import (
    SCHEDULED_MART_SETS,
    history_marts_to_build,
    read_history_schedule,
)
from eatbid.mart.models import (
    MartBuildPlan,
    MartBuildResult,
    MartName,
    region_scheme_for,
)
from eatbid.mart.open_auction_snapshot import open_auction_snapshot_filler
from eatbid.mart.open_snapshot_reuse import reusable_open_snapshot
from eatbid.mart.org_round_summary import fill_org_round_summary
from eatbid.mart.postgres_repository import PsycopgMartBuildRepository
from eatbid.mart.reaper import reap_expired_builds
from eatbid.mart.win_rate_distribution import fill_win_rate_distribution
from eatbid.monitoring.backup import (
    BACKUP_EXPECTATIONS,
    BackupExpectation,
    BackupObject,
    evaluate_backups,
)
from eatbid.monitoring.cluster import evaluate_cluster
from eatbid.monitoring.github import WorkflowExpectation, evaluate_workflows
from eatbid.monitoring.heartbeat import beat
from eatbid.monitoring.ledger import PostgresViolationLedger
from eatbid.monitoring.notify import send_telegram
from eatbid.monitoring.operator_alerts import OperatorAlertLedger, run_operator_alerts
from eatbid.monitoring.round import record_round
from eatbid.monitoring.runner import (
    MonitoringResult,
    ViolationProbe,
    run_expectation_check,
)
from eatbid.monitoring.screen_speed import evaluate_screen_speed, screen_speed_key
from eatbid.monitoring.state import decode_state
from eatbid.monitoring.status_cluster import METRICS_QUERY_URL
from eatbid.monitoring.status_collect import StatusSources
from eatbid.monitoring.store import R2BackupLister, R2StateStore
from eatbid.pipeline.advance import CompletedWindow, next_window
from eatbid.pipeline.capture import capture
from eatbid.pipeline.code_vocabulary import (
    CodeVocabularyCapturePlan,
    CodeVocabularyServices,
    capture_code_vocabulary,
    project_code_vocabulary_observation,
)
from eatbid.pipeline.collection_window import (
    SEOUL_TIME,
    WATCH_MODE,
    resolve_collection_window,
)
from eatbid.pipeline.contract_scan import ScanCandidate, scan_candidates
from eatbid.pipeline.discover import DiscoveryPlan, discover_release
from eatbid.pipeline.discovery_persistence import RawFirstDiscoveryPersistence
from eatbid.pipeline.normalize import normalize_observation
from eatbid.pipeline.project import project_publication
from eatbid.pipeline.reference import (
    ReferenceCapturePlan,
    ReferenceServices,
    capture_reference,
    project_reference,
)
from eatbid.pipeline.refetch_baseline import PsycopgRefetchBaselineReader
from eatbid.pipeline.replay import ReplayServices, replay_observations
from eatbid.pipeline.replay_target import (
    STALLED_PROJECTING_AFTER,
    STALLED_VALIDATED_AFTER,
    FailedPublication,
    select_replay_target,
)
from eatbid.pipeline.source_hold import (
    EAT_SOURCE,
    SCHEDULED_SOURCE_MODES,
    SourceHeldError,
)
from eatbid.pipeline.validate import validate_run
from eatbid.pipeline.watch_tick import WatchTickPlan, run_watch_tick
from eatbid.source.eat.http_client import EatHttpClient
from eatbid.source.reference.mois_client import build_reference_client
from eatbid.source.retry import TransientRetryPolicy
from eatbid.storage.r2_store import R2RawObjectStore, R2Settings
from eatbid.transaction_scope import (
    UncommittedStepError,
    require_idle,
    rollback_leftover,
)
from eatbid.value_check.store import PsycopgValueCheckStore
from eatbid.watch_stages import ApplicationWatchStages, CountingTransport

# 발행에 이르지 못한 상세 관측. 정규화된 적이 없거나 격리됐거나 정규화됐지만 revision이 없는 것 전부다. 창 범위는
# 목록 요청 파라미터에서만 파생된다(backfill_coverage와 같은 자리). 관측마다 raw 객체 하나라 같은 공고가 여러 창에
# 있으면 여러 번 보이며 그것이 맞다 — 보는 것은 공고가 아니라 raw다.
_SCAN_CANDIDATES_SQL = """
    select o.observation_id, b.object_key, o.content_sha256, u.request_params ->> 'ELCTRN_BID_ID'
      from ingest.raw_observation o
      join ingest.request_unit u on u.request_unit_id = o.request_unit_id
      join ingest.raw_blob b on b.content_sha256 = o.content_sha256
     where o.endpoint = 'bid-detail'
       and u.request_params ? 'ELCTRN_BID_ID'
       and not exists (
             select 1
               from ingest.normalized_record nr
               join core.auction_revision ar on ar.normalized_record_id = nr.normalized_record_id
              where nr.observation_id = o.observation_id
           )
       {window_filter}
     order by o.observation_id
     limit %(limit)s
"""
_SCAN_WINDOW_FILTER = """
       and exists (
             select 1
               from ingest.source_release_observation so
               join ingest.source_release_run sr on sr.source_release_id = so.source_release_id
               join ingest.request_unit lu on lu.run_id = sr.run_id and lu.endpoint = 'bid-list'
              where so.observation_id = o.observation_id
                and lu.request_params ->> 'P_BID_BGNG_DT' >= %(window_start)s
                and lu.request_params ->> 'P_BID_END_DT' <= %(window_end)s
           )
"""


def _log_tolerated(observation_id: int, reason: str) -> None:
    """계약 밖이라 모름으로 내린 칸을 실행 로그에 남긴다(ADR 0056 결정 3).

    machine result가 아니라 로그인 이유는 정규화가 CLI 경계로 값을 돌려주지 않기 때문이다. 이 줄은
    계약이 아니라 기록이며, Argo가 파드 로그를 R2와 OpenObserve로 보내므로 회차별로 다시 볼 수 있다.
    """
    print(
        json.dumps(
            {
                "event": "tolerated-out-of-contract-field",
                "observation_id": observation_id,
                "reason": reason,
            },
            sort_keys=True,
            separators=(",", ":"),
        )
    )


# 발행이 실패한 백필 창의 후보다. 창과 release를 잇는 방법은 `ingest.backfill_coverage` 뷰와 같다 —
# 목록 요청의 날짜 파라미터가 그 release가 어느 창인지를 말하는 유일한 사실이다. 정의를 둘로 만들지
# 않으려면 같은 근거를 써야 한다(EAT-274).
#
# **아직 안 채워진 창인지는 `ingest.backfill_coverage`가 말한다.** 이전 판은 그 판단을 자기 안에서
# 다시 내렸다 — "이 release에 published publication이 없으면 미완"으로 봤다. 그러면 한 창을 뒤이은
# 다른 release가 채운 경우를 못 본다. 2026-09-20 운영에서 후보 13개 중 위 열 개가 전부 이미
# `is_complete`인 창이었고, 최신순으로 첫 하나를 고르는 규칙 탓에 매 회차가 끝난 창을 다시 발행하면서
# 실제로 막힌 2024-07·08·10은 목록 맨 아래에서 차례를 못 받았다.
#
# 진도는 파생이고 그 view가 정의를 소유한다(ADR 0052 결정 2). 같은 사실을 두 곳이 계산하면 둘이
# 갈리고, 갈린 쪽이 조용히 이긴다.
#
# **`validated`에 멈춘 publication도 후보다(EAT-296).** 검증 뒤 project가 결론 없이 죽으면 publication은
# failed가 아니라 validated로 남고, failed만 보던 이전 판에서는 그런 창을 영원히 다시 시도하지 않았다
# (2026-09 daily-reconcile 두 창, core.organization 교착). 기준 시각은 DB의 now()가 아니라 명령의 --as-of다 —
# 같은 입력이면 같은 후보가 나와야 재현과 시험이 된다. 멈춘 뒤 replay가 있었는지는 여기서 시각만 모아 오고
# 고를지 말지는 `select_replay_target`이 정한다. replay run은 `source_release_run`에 매이지 않으므로 관측
# 매니페스트(`replay_input`)를 release 관측(`source_release_observation`)에 대어 release를 찾는다. 두 표의
# 기본 키가 (run, 관측)·(release, 관측)이라 replay run 수만큼의 index 탐색이다.
#
# **감시 줄 run은 후보가 아니다(ADR 0115 결정 3).** 감시 회차는 2분마다 오늘 창의 새 공고만 부르므로 그 실패는 다음 회차와
# 정시 수집이 다시 부른다. 후보로 주우면 오늘 창 하나를 놓고 replay가 2분마다 생긴 실패 release를 차례로 다시 돈다.
#
# **해소되지 않은 제외가 남은 창도 후보다(ADR 0061 결정 5, EAT-294).** 그 창은 원장 덕에 `is_complete`라 위
# 갈래에는 걸리지 않지만, 계약을 고친 뒤 재파싱이 채울 자리가 남아 있다. 상태는 `excluded`이고 선택 규칙은
# failed와 같다(이미지가 다를 때만). 그 이미지는 해소 안 된 제외 관측을 **마지막으로 시도한** run의 것이다 —
# 그 관측을 제외로 적은 발행의 run과, 그 관측을 입력으로 받은 replay run 중 가장 늦게 시작한 것. 제외를 처음
# 적은 이미지를 쓰면 새 이미지의 replay가 또 제외하거나 실패해도 옛 이미지 기준으로 매 회차 같은 창을 다시
# 고른다. 이미 revision을 얻은 관측은 세지 않는다 — 같은 창의 다른 release가 채운 관측을 붙들고 있으면 그
# release가 끝없이 뽑힌다. 관측 단위 해소 판정은 `backfill_coverage`의 `excluded_observation`과 같은 규칙이다.
_REPLAY_CANDIDATES_SQL = """
with window_release as (
    select distinct u.request_params ->> 'P_BID_BGNG_DT' as window_start,
           u.request_params ->> 'P_BID_END_DT' as window_end,
           sr.source_release_id
      from ingest.request_unit u
      join ingest.source_release_run sr on sr.run_id = u.run_id
     where u.endpoint = 'bid-list'
       and u.request_params ? 'P_BID_BGNG_DT'
       and u.request_params ? 'P_BID_END_DT'
),
blocked_candidate as (
select w.source_release_id, p.publication_id, r.build_sha, w.window_start,
       case when p.status = 'failed' then 'failed' else 'stalled' end as state,
       p.validated_at,
       case when p.status in ('validated', 'projecting') then (
           select max(rr.started_at)
             from ingest.run rr
            where rr.mode = 'replay'
              and rr.started_at > p.validated_at
              and exists (
                  select 1
                    from ingest.replay_input ri
                    join ingest.source_release_observation sro
                      on sro.observation_id = ri.observation_id
                     and sro.source_release_id = w.source_release_id
                   where ri.run_id = rr.run_id
              )
       ) end as last_replay_started_at
  from window_release w
  join ingest.source_release_run sr on sr.source_release_id = w.source_release_id
  join ingest.publication p
    on p.run_id = sr.run_id
   and (p.status = 'failed'
        or (p.status = 'validated'
            and p.validated_at < %(as_of)s::timestamptz - %(stall_after)s::interval)
        or (p.status = 'projecting'
            and p.projection_progressed_at
                < %(as_of)s::timestamptz - %(projecting_stall_after)s::interval))
  join ingest.run r on r.run_id = p.run_id and r.mode <> 'watch'
  join ingest.source_release rel on rel.source_release_id = w.source_release_id
  join ingest.backfill_coverage c
    on c.window_start = w.window_start and c.window_end = w.window_end
 where rel.status = 'sealed'
   and not c.is_complete
),
unresolved_exclusion as (
    select distinct w.source_release_id, w.window_start, e.observation_id
      from window_release w
      join ingest.source_release rel
        on rel.source_release_id = w.source_release_id and rel.status = 'sealed'
      join ingest.backfill_coverage c
        on c.window_start = w.window_start and c.window_end = w.window_end
      join ingest.source_release_observation sro on sro.source_release_id = w.source_release_id
      join ingest.publication_exclusion e on e.observation_id = sro.observation_id
      join ingest.publication ep on ep.publication_id = e.publication_id and ep.status = 'published'
     where c.unresolved_exclusions > 0
       and not exists (
           select 1
             from ingest.normalized_record nr
             join core.auction_revision rev on rev.normalized_record_id = nr.normalized_record_id
            where nr.observation_id = e.observation_id
       )
),
exclusion_attempt as (
    select u.source_release_id, u.window_start, p.publication_id, r.build_sha, r.started_at
      from unresolved_exclusion u
      join ingest.publication_exclusion e on e.observation_id = u.observation_id
      join ingest.publication p on p.publication_id = e.publication_id
      join ingest.run r on r.run_id = p.run_id and r.mode <> 'watch'
    union all
    select u.source_release_id, u.window_start, p.publication_id, rr.build_sha, rr.started_at
      from unresolved_exclusion u
      join ingest.run rr on rr.mode = 'replay'
      join ingest.replay_input ri on ri.run_id = rr.run_id and ri.observation_id = u.observation_id
      join ingest.publication p on p.run_id = rr.run_id
),
excluded_candidate as (
    select distinct on (source_release_id)
           source_release_id, publication_id, build_sha, window_start,
           'excluded' as state,
           null::timestamptz as validated_at,
           null::timestamptz as last_replay_started_at
      from exclusion_attempt
     order by source_release_id, started_at desc, publication_id
)
select source_release_id, publication_id, build_sha, window_start, state,
       validated_at, last_replay_started_at
  from (
    select * from blocked_candidate
    union all
    select * from excluded_candidate
  ) candidate
 order by window_start desc
"""



def replay_candidate_parameters(as_of: datetime) -> dict[str, object]:
    """`_REPLAY_CANDIDATES_SQL`의 매개변수다. 멈춤 임계 둘을 한 자리에서 채워 시험과 명령이 같은 값을 쓴다."""
    return {
        "as_of": as_of,
        "stall_after": STALLED_VALIDATED_AFTER,
        "projecting_stall_after": STALLED_PROJECTING_AFTER,
    }

class Application:
    """왜: 정상·예외 경로 모두 같은 concrete resource owner가 정확히 한 번 닫는다."""

    def __init__(
        self,
        *,
        connection: Any,
        http_client: Any,
        raw_store: Any = None,
        ingest_repository: Any = None,
        release_repository: Any = None,
        normalization_repository: Any = None,
        publication_repository: Any = None,
        replay_repository: Any = None,
        projection_repository: Any = None,
        mart_repository: Any = None,
        learned_pick_store: Any = None,
        value_check_store: Any = None,
        reference_http_client: Any = None,
        notify_cache: Any = None,
        monitoring: Any = None,
        hold_repository: Any = None,
        watch_repository: Any = None,
        sent_requests: Any = None,
        watch_heartbeat: Any = None,
        page_budget: int = 1,
    ) -> None:
        # 소스 차단 보류(ADR 0055). 정시 실행은 소스를 부르기 전에 이것을 읽고, discover와 capture는 차단 응답을 보면
        # 여기에 적는다. 없으면(테스트 조립) 보류를 모르는 채 돈다.
        self._holds = hold_repository
        self._connection = connection
        self._http = http_client
        self._store = raw_store
        self._ingest = ingest_repository
        self._release = release_repository
        self._normalization = normalization_repository
        self._publication = publication_repository
        self._replay = replay_repository
        self._projection = projection_repository
        self._mart = mart_repository
        # 학습 맞춤 build는 일반 mart 저장소와 다른 저장소가 쓴다(부속 표·과거 기록 예약에 끼지 않는다, ADR 0076).
        self._learned_pick = learned_pick_store
        # 확인 대상 성적 build는 앞 build의 다른 대상 줄을 옮기는 채움이라 따로 쓴다(ADR 0090 결정 8).
        self._value_check = value_check_store
        # 정부 파일 다운로드는 eaT client의 재시도·헤더 정책을 쓰지 않는다. 소스가 다르면 실패
        # 모양도 다르고, 한쪽 정책을 다른 쪽에 물려 두면 어느 소스의 규칙인지 알 수 없어진다.
        self._reference_http = reference_http_client
        # 무효화 알림은 조립 시점에 주입한다. 설정이 없으면 None이고 파이프라인은 그 사실을 모른 채
        # 그대로 돈다 — 캐시 신선도는 발행의 성공 조건이 아니다(ADR 0036-3).
        self._notify_cache = notify_cache
        # 감시는 수집 DAG의 일부가 아니라 운영자 entrypoint다. 조립 시점에 없으면 None이고, 그때는
        # 명령이 실패한다. 없는 채로 성공하면 알림이 안 가는 상태가 정상으로 보인다.
        self._monitoring = monitoring
        # 감시 줄(ADR 0115 결정 3)의 상태 표와, eaT로 나간 요청 수(회차 줄의 `source_calls`)다. 없으면 감시 명령이 실패한다.
        self._watch = watch_repository
        self._sent_requests = sent_requests
        # 감시 줄 바깥 heartbeat다. 정시 감시의 것과 다른 check라 따로 받는다(ADR 0115 결정 9). 없으면 보내지 않는다.
        self._watch_heartbeat = watch_heartbeat
        self._page_budget = page_budget
        self._closed = False

    @classmethod
    def for_test(cls, *, connection: Any, http_client: Any) -> Application:
        return cls(connection=connection, http_client=http_client)

    def run_command(self, method_name: str, args: argparse.Namespace) -> Any:
        """CLI가 명령(단계) 하나를 부르는 유일한 경계다. 앞뒤로 공유 연결이 비어 있는지 본다(ADR 0059 결정 2).

        왜 close()만으로 부족한가: chunk 명령은 한 연결로 여러 건을 차례로 부르므로, 한 건이 남긴
        트랜잭션 위에서 다음 건의 블록이 savepoint가 되어 그 쓰기가 성공한 채 사라진다. 프로세스 끝의
        가드는 그것을 건이 다 지나간 뒤에야 본다.

        예외가 나면 원 연결을 먼저 되감는다. 그 뒤에 도는 실패 기록(chunk 보고, CLI 최종 경계)이나
        다음 건이 원 연결이 쥔 행 잠금을 기다리며 멈추지 않게 하려는 것이다. 원래 예외는 그대로
        올리고, 남아 있던 트랜잭션은 그 예외의 note로만 덧붙인다 — 가드가 원인을 덮으면 안 된다.
        """
        require_idle(
            self._connection,
            message=(
                f"database transaction was already open before command {method_name} started"
            ),
            error_type=UncommittedStepError,
        )
        try:
            result = getattr(self, method_name)(args)
        except Exception as error:
            _rollback_after_failure(self._connection, error, method_name)
            raise
        if rollback_leftover(self._connection) is not None:
            raise UncommittedStepError(
                f"database work was left uncommitted by command {method_name}; "
                "it reported success but nothing was stored"
            )
        return result

    def discover(self, args: argparse.Namespace) -> Any:
        # 정시 수집은 열린 보류가 있으면 소스를 부르기 전에 끝난다. run도 release도 만들지 않는다. 실패로
        # 남는 것이 의도다 — 오늘의 공고가 화면에 없는 것은 사람이 알아야 하고, 그 실패는 소스 호출 0회다
        # (ADR 0055 결정 3).
        if args.mode in SCHEDULED_SOURCE_MODES and self._holds is not None:
            hold = self._holds.open_hold(EAT_SOURCE, now=datetime.now(UTC))
            if hold is not None:
                raise SourceHeldError(hold)
        persistence = RawFirstDiscoveryPersistence(
            ingest_repository=self._ingest,
            release_repository=self._release,
            raw_store=self._store,
            baseline_reader=PsycopgRefetchBaselineReader(self._connection, self._store),
            first_seen=PsycopgFirstSeenRecorder(self._connection),
            watch_selector=(
                partial(_select_watch_new, self._watch) if self._watch is not None else None
            ),
        )
        window = resolve_collection_window(
            args.mode,
            as_of=args.as_of,
            start_date=args.start_date,
            end_date=args.end_date,
        )
        plan = DiscoveryPlan(
            source_release_id=args.source_release_id,
            run_id=args.run_id,
            detail_run_id=args.detail_run_id,
            mode=args.mode,
            release_name=args.release_name,
            workflow_name=args.workflow_name,
            as_of=args.as_of,
            build_sha=args.build_sha,
            parser_version=args.parser_version,
            started_at=args.started_at,
            completed_at=args.completed_at,
            start_date=window.start_date,
            end_date=window.end_date,
            progress_status_code=args.progress_status_code,
            region_code=args.region_code,
            page_size=args.page_size,
            page_budget=self._page_budget,
        )
        with self._holding_on_throttle(
            source=EAT_SOURCE, run_id=plan.run_id, endpoint="bid-list"
        ):
            return discover_release(plan, persistence, self._http)

    @contextmanager
    def _holding_on_throttle(self, *, source: str, run_id: UUID, endpoint: str) -> Iterator[None]:
        """차단 응답(403·429)을 본 자리에서 보류를 적고 그 오류를 그대로 올린다(ADR 0055 결정 2, ADR 0133 결정 5).

        목록과 상세가 같은 경계를 쓴다. 한쪽이 빠지면 막힌 소스를 다음 회차가 다시 두드린다. 보류 때문에 부르지 않은 경우
        (SourceHeldError)는 소스가 준 응답이 아니라서 새 보류의 근거가 아니다.
        """
        try:
            yield
        except SourceThrottledError as error:
            if self._holds is not None and not isinstance(error, SourceHeldError):
                self._holds.record_throttle(
                    source=source,
                    run_id=run_id,
                    detail=f"HTTP {error.status_code} on {error.phase or endpoint}",
                    now=datetime.now(UTC),
                )
            raise

    def watch_tick(self, args: argparse.Namespace) -> WatchTick:
        """감시 회차 하나를 돈다(ADR 0115 결정 3). 단계는 정시 수집과 같은 명령이다 — 순서와 실패 판정은 `run_watch_tick`이 갖는다."""
        if self._watch is None or self._sent_requests is None:
            raise RuntimeError("watch tick requires the watch repository and the request counter")
        stages = ApplicationWatchStages(
            application=self,
            connection=self._connection,
            watch=self._watch,
            holds=self._holds,
            release=self._release,
            sent_requests=self._sent_requests,
        )
        tick = run_watch_tick(
            WatchTickPlan(
                workflow_uid=args.workflow_uid,
                started_at=args.started_at,
                build_sha=args.build_sha,
                parser_version=args.parser_version,
                workflow_name=args.workflow_name,
            ),
            stages,
            clock=lambda: datetime.now(UTC),
            report_failure=_report_watch_failure,
        )
        # 실패한 회차는 치지 않는다 — 실패가 25분 이어지면 바깥이 알린다. 보류·멈춤은 살아 있다는 신호라 친다.
        if tick.outcome != "failed" and self._watch_heartbeat is not None:
            self._watch_heartbeat()
        return tick

    def watch_close(self, args: argparse.Namespace) -> Any:
        """실패·상한 초과로 끝난 감시 Workflow의 열린 run과 planned release를 닫는다. Workflow `onExit`만 부른다.

        회차 줄은 쓰지 않는다 — 죽은 회차의 빈자리는 `watch-tick-gap`과 보고의 "줄 없음"이 따로 센다(ADR 0115 결정 3).
        """
        if self._watch is None:
            raise RuntimeError("watch close requires the watch repository")
        plan = WatchTickPlan(
            workflow_uid=args.workflow_uid,
            started_at=args.started_at,
            build_sha=args.build_sha,
            parser_version="",
        )
        closed = self._watch.close_open_runs(
            category=args.failure_category,
            now=datetime.now(UTC),
            run_ids=(plan.discovery_run_id, plan.detail_run_id),
        )
        return {"closed_run_ids": [str(run_id) for run_id in closed]}

    def watch_pause(self, args: argparse.Namespace) -> Any:
        """감시 줄 스위치를 쓰는 유일한 길이다 — 멈춤(2시간 이내)·풀기·사람 확인(ADR 0115 결정 3). 사람이 psql로 쓰지 않는다."""
        if self._watch is None:
            raise RuntimeError("watch pause requires the watch repository")
        now = datetime.now(UTC)
        if args.action == "resume":
            self._watch.resume(now=now)
            return {"action": "resume"}
        if args.action == "ack":
            self._watch.acknowledge(now=now, acknowledged_by=args.by)
            return {"action": "ack", "acknowledged_by": args.by}
        until = self._watch.pause(
            now=now, duration=timedelta(minutes=args.minutes), paused_by=args.by, reason=args.reason
        )
        return {"action": "pause", "paused_until": until.isoformat()}

    def capture(self, args: argparse.Namespace) -> Any:
        planned = self._release.load_preplanned_detail_request(
            args.source_release_id, args.run_id, args.external_bid_id
        )
        with self._holding_on_throttle(
            source=planned.source, run_id=planned.run_id, endpoint=planned.endpoint
        ):
            observation = capture(
                CaptureRequest(
                    request_unit_id=planned.request_unit_id,
                    run_id=planned.run_id,
                    source=planned.source,
                    endpoint=planned.endpoint,
                    params=planned.params,
                ),
                self._store,
                self._ingest,
                self._http,
                # 감시 줄만 404를 그 공고의 격리로 둔다. 판정은 인자가 아니라 계획한 run의 모드다(ADR 0115 결정 3).
                record_missing_tolerated=planned.run_mode == WATCH_MODE,
            )
        self._release.ensure_captured_observation(
            args.source_release_id, args.run_id, observation.observation_id
        )
        return observation

    def normalize(self, args: argparse.Namespace) -> None:
        self._release.require_processing_observation(
            args.source_release_id, args.run_id, args.observation_id
        )
        normalize_observation(
            processing_run_id=args.run_id,
            observation_id=args.observation_id,
            parser_version=args.parser_version,
            normalized_at=args.normalized_at,
            store=self._store,
            repository=self._normalization,
            on_tolerated=_log_tolerated,
        )

    def validate(self, args: argparse.Namespace) -> Any:
        # release 봉인이 먼저다. 격리가 있어도 관측 집합은 완결됐고(ADR 0025), 발행 가능 여부는 그
        # 다음 완결 gate가 따로 판정한다. 그래야 실패한 회차도 replay 입력이 되는 봉인된 release를 남긴다.
        self._release.reconcile_and_seal(
            args.source_release_id, args.run_id, sealed_at=args.validated_at
        )
        validation = validate_run(
            run_id=args.run_id,
            publication_id=args.publication_id,
            validated_at=args.validated_at,
            repository=self._publication,
        )
        self._close_superseded_releases(args.source_release_id, now=args.validated_at)
        # publication을 실패로 기록한 뒤 0으로 끝나면 DAG가 project로 이어져 엉뚱한 자리에서 설정
        # 오류로 죽는다. ledger에 남긴 category가 곧 이 프로세스의 exit code다(EAT-122).
        if validation.status == "failed":
            if validation.failure_category is None:
                raise RuntimeError("failed publication has no failure category")
            raise PublicationFailedError(
                validation.failure_category, publication_id=args.publication_id
            )
        return validation

    def _close_superseded_releases(self, sealed_release_id: UUID, *, now: datetime) -> None:
        """이 회차가 봉인돼 이어 갈 이유가 없어진 앞 회차를 닫는다(ADR 0135). 닫지 못해도 이 회차의 발행은 그대로 간다.

        뒷정리가 실패했다고 받은 공고를 내보내지 않으면 끊긴 회차 하나가 다음 회차까지 막는다. 남은 회차는 다음 봉인이 다시
        닫고, 계속 남으면 `planned-release-age` 기대가 사람을 부른다.
        """
        try:
            closed = self._release.close_superseded_releases(sealed_release_id, now=now)
        except (psycopg.Error, SourceReleaseRepositoryError) as error:
            # 예외 문장에는 DSN 같은 provider 상세가 실릴 수 있어 클래스 이름만 남긴다.
            _log_event(
                "superseded-release-close-failed",
                sealed_release_id=str(sealed_release_id),
                reason=type(error).__name__,
            )
            return
        for source_release_id in closed:
            _log_event(
                "superseded-release-closed",
                sealed_release_id=str(sealed_release_id),
                source_release_id=str(source_release_id),
            )

    def next_backfill_window(self, args: argparse.Namespace) -> Any:
        """다음에 채울 창 하나를 고른다. 아무것도 바꾸지 않는 읽기다.

        판단의 재료는 `ingest.backfill_coverage` 하나다. 그 view가 "이 창은 끝났다"의 정의를 소유하고
        전진 판단과 대시보드가 같은 답을 본다(ADR 0052 결정 2). 여기서 SQL을 따로 적으면 정의가
        둘이 된다.
        """
        # 열린 보류가 있으면 고를 창이 없다. 전진은 조용히 기다린다 — 백필은 하루 늦어도 되는 일이고, 소스를
        # 부르지 않는 것이 목적이다(ADR 0055 결정 3). 보류 자체는 기대가 든다.
        if (
            self._holds is not None
            and self._holds.open_hold(EAT_SOURCE, now=datetime.now(UTC)) is not None
        ):
            return None
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                "select window_start, window_end, is_complete, failed_publications"
                " from ingest.backfill_coverage"
            )
            coverage = tuple(
                CompletedWindow(
                    start_date=str(row[0]),
                    end_date=str(row[1]),
                    is_complete=bool(row[2]),
                    failed_publications=int(row[3]),
                )
                for row in cursor.fetchall()
            )
        return next_window(
            as_of=args.as_of.astimezone(SEOUL_TIME).date(),
            floor=args.floor_date,
            coverage=coverage,
        )

    def learned_pick_values(self, args: argparse.Namespace) -> Any:
        """예약 entrypoint다. 활성 모형으로 켜진 업체 × 마감 전 하한 90% 공고의 값을 새 값 build로 만든다(ADR 0076 결정 4).

        5분 회차는 `--only-if-firm-waiting`으로 부른다. 활성 값 build가 다루지 않은 대상 업체가 있을 때만 계산한다(ADR 0148 결정 2).

        계산 모듈(numpy)은 이 명령이 불릴 때만 적재한다. 다른 명령의 시작 비용에 얹지 않으려는 것이다.
        """
        from eatbid.learned_pick.values_job import build_learned_pick_values

        return build_learned_pick_values(
            self._connection,
            self._require_learned_pick_store(),
            as_of=args.as_of,
            built_at=args.built_at,
            build_sha=args.build_sha,
            only_if_firm_waiting=args.only_if_firm_waiting,
        )

    def learned_pick_model_import(self, args: argparse.Namespace) -> Any:
        """운영자 entrypoint다. 이미지에 실린 연구 동결 모형을 모형 build로 올리고 활성화한다(ADR 0076 2026-12 한시 보완)."""
        from eatbid.learned_pick.model_import import (
            frozen_model,
            import_learned_pick_model,
        )

        return import_learned_pick_model(
            self._connection,
            self._require_learned_pick_store(),
            frozen_model(args.frozen_month),
            as_of=args.as_of,
            built_at=args.built_at,
            build_sha=args.build_sha,
        )

    def learned_pick_train(self, args: argparse.Namespace) -> Any:
        """예약 entrypoint다. 개찰 달 M 모형을 운영에서 학습해 모형 build로 물린다(ADR 0076 결정 4, #284).

        torch는 이 명령이 불릴 때만 적재한다 — `learn` 꼴 이미지에만 있다. 시작 시각은 명령이 잰다(그 꼴에는 `date`가 없다).
        """
        from eatbid.learned_pick.train_job import train_learned_pick_model

        def now() -> datetime:
            return datetime.now(UTC)

        return train_learned_pick_model(
            self._connection,
            self._require_learned_pick_store(),
            as_of=args.as_of,
            built_at=args.built_at or now(),
            build_sha=args.build_sha
            or validate_build_sha(os.environ.get("BUILD_SHA", "")),
            now=now,
            award_month=args.award_month,
        )

    def value_check_replay(self, args: argparse.Namespace) -> Any:
        """예약 entrypoint다. 확인 대상 대기 줄 하나를 재생해 새 성적 build로 올린다. 할 일이 없으면 쓰지 않는다(ADR 0090 결정 8)."""
        from eatbid.value_check.job import run_value_check_replay

        if self._value_check is None:
            raise RuntimeError("value check store is not configured")
        return run_value_check_replay(
            self._connection,
            self._value_check,
            as_of=args.as_of,
            built_at=args.built_at,
            build_sha=args.build_sha,
        )

    def value_check_model_archive(self, args: argparse.Namespace) -> Any:
        """운영자 entrypoint다. 이미지에 실린 연구 달별 K2 모형을 활성화하지 않고 보관한다(ADR 0090 결정 6)."""
        from eatbid.value_check.model_archive import (
            archive_value_check_models,
            archived_models,
        )

        return archive_value_check_models(
            self._connection,
            self._require_learned_pick_store(),
            archived_models(),
            as_of=args.as_of,
            built_at=args.built_at,
            build_sha=args.build_sha,
        )

    def _require_learned_pick_store(self) -> Any:
        if self._learned_pick is None:
            raise RuntimeError("learned pick store is not configured")
        return self._learned_pick

    def reap_marts(self, args: argparse.Namespace) -> Any:
        """예약 entrypoint다. `retain_until`이 지난 superseded build의 mart 행을 회수한다(EAT-254).

        어떤 run에도 매이지 않고 build 원장 행은 건드리지 않는다. 활성 build와 mutex를 다투지 않는 이유는
        superseded가 종착 상태이고 행 삭제는 표의 trigger가 build 상태로 다시 거르기 때문이다(ADR 0034).
        """
        return reap_expired_builds(self._connection, as_of=args.as_of)

    def backfill_reserve_price_draws(self, args: argparse.Namespace) -> Any:
        """운영자 entrypoint다. 표가 생기기 전에 공개한 공고의 추첨 후보를 정규화 기록에서 세거나 옮긴다(#1293).

        발행 mutex를 잡지 않는다. 잡으면 옮기는 동안 수집 발행이 멈춘다. 투영과 겹치는 것은 같은 개정본을 다시
        투영하는 재처리뿐이다. 그때는 한쪽이 다른 쪽의 커밋을 기다리고 먼저 넣은 줄이 남는다(ADR 0134 결정 2).
        """
        return backfill_reserve_price_draws(
            self._connection,
            mode=args.mode,
            opened_from=args.opened_from,
            on_progress=lambda progress: print(
                f"mode={args.mode} opened-from={opened_from_label(args.opened_from)}"
                f" auction={progress.last_auction_id}/{progress.max_auction_id} draws={progress.draws}",
                file=sys.stderr,
                flush=True,
            ),
        )

    def next_replay_target(self, args: argparse.Namespace) -> Any:
        """다시 시도할 가치가 있는 실패·멈춤·제외 창 하나를 고른다. 아무것도 바꾸지 않는 읽기다(EAT-274,
        EAT-296, EAT-294).

        완결된 창의 실패 기록은 후보가 아니다 — 한 창이 여러 번 실패한 뒤 성공했다면 그 창은 닫힌 것이고,
        실패 기록은 진단용으로 남아 있을 뿐이다. 다만 원장의 제외로 완결된 창은 해소되지 않은 제외가 남는 한
        후보다(ADR 0061 결정 5).
        """
        # 읽기도 transaction 블록 안에서 한다. 블록 없이 커서만 쓰면 psycopg가 연 암묵 transaction이
        # 닫히지 않은 채 남고, close()의 가드가 그것을 "저장 안 된 채 끝났다"로 보고 실패시킨다
        # (EAT-273). 이 명령은 아무것도 쓰지 않으므로 뒤이어 commit해 줄 사람도 없다.
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                _REPLAY_CANDIDATES_SQL,
replay_candidate_parameters(args.as_of),
            )
            candidates = tuple(
                FailedPublication(
                    source_release_id=row[0],
                    publication_id=row[1],
                    build_sha=str(row[2]),
                    window_start=str(row[3]),
                    state=row[4],
                    validated_at=row[5],
                    last_replay_started_at=row[6],
                )
                for row in cursor.fetchall()
            )
        return select_replay_target(
            candidates,
            build_sha=args.build_sha,
            run_id=args.run_id,
            as_of=args.as_of,
        )

    def check_expectations(self, args: argparse.Namespace) -> Any:
        # 운영자·스케줄 entrypoint다. 어떤 DAG에도 들지 않으며 수집 상태를 바꾸지 않고 읽기만 한다.
        if self._monitoring is None:
            raise RuntimeError(
                "감시 알림 설정이 없습니다. TELEGRAM_BOT_TOKEN·TELEGRAM_CHAT_ID를 주입하십시오."
            )
        return self._monitoring.run()

    def scan_contract(self, args: argparse.Namespace) -> Any:
        """운영자 entrypoint다. 발행되지 않은 상세 관측의 raw에 지금 파서를 돌려 격리 사유를 모은다. DB에 쓰지
        않고 R2는 읽기만 한다(EAT-251). 창 범위를 주면 그 창의 release에 속한 관측만 본다."""
        parameters: dict[str, Any] = {"limit": args.limit}
        window_filter = ""
        if args.window_start and args.window_end:
            window_filter = _SCAN_WINDOW_FILTER
            parameters.update(
                {"window_start": args.window_start, "window_end": args.window_end}
            )
        with self._connection.transaction(), self._connection.cursor() as cursor:
            cursor.execute(
                _SCAN_CANDIDATES_SQL.format(window_filter=window_filter), parameters
            )
            candidates = [
                ScanCandidate(
                    observation_id=int(row[0]),
                    object_key=str(row[1]),
                    content_sha256=str(row[2]),
                    external_bid_id=str(row[3]),
                )
                for row in cursor.fetchall()
            ]
        return scan_candidates(
            candidates,
            read_raw=self._store.read,
            parser_version=args.parser_version,
            now=datetime.now(UTC),
            on_progress=lambda report: print(
                f"scanned={report.scanned} ok={report.ok} quarantined={report.quarantined}",
                flush=True,
            ),
        )

    def close_stalled_run(self, args: argparse.Namespace) -> Any:
        """전진이 멎은 run을 운영자 판정으로 닫는다(EAT-234).

        `fail-release`와 나눈 이유는 닫는 대상이 다르기 때문이다. 그쪽은 `planned` release를 닫으면서
        딸린 run을 함께 닫는데, capture까지 성공해 release가 이미 봉인된 뒤 프로세스가 사라지면 그
        경로가 닿지 않는다. 그런 run은 어느 쪽으로도 닫히지 않아 `backfill-progress` 위반이 영원히
        열린 채 남는다.
        """
        with self._connection.transaction(), self._connection.cursor() as cursor:
            mode = close_stalled_run_in(
                cursor,
                run_id=args.run_id,
                outcome=args.outcome,
                ended_at=args.ended_at,
                failure_category=args.failure_category,
                stall_after=args.stall_after,
            )
        return {
            "run_id": str(args.run_id),
            "mode": mode,
            "outcome": args.outcome,
            "failure_category": args.failure_category,
        }

    def fail_release(self, args: argparse.Namespace) -> Any:
        # 운영자 판정이다. planned는 같은 run으로 이어 갈 수 있는 상태라, 포기를 정한 사람이 release와 열린 run을 같은 category로
        # 닫는다(EAT-122). 스스로 닫히는 것은 더 늦은 회차가 봉인된 정시 회차뿐이고 그 길은 `validate`에 있다(ADR 0135).
        return self._release.fail_release(
            args.source_release_id,
            failure_category=args.failure_category,
            failed_at=args.failed_at,
        )

    def project(self, args: argparse.Namespace) -> None:
        self._release.require_publication_corpus(
            args.source_release_id, args.run_id, args.publication_id
        )
        project_publication(
            publication_id=args.publication_id,
            projector_version=args.build_sha,
            activated_at=args.activated_at,
            repository=self._projection,
        )
        # core가 새 사실을 공개한 뒤에만 부른다. 앞에서 부르면 화면이 옛 값을 다시 캐시한다.
        self._revalidate_web_cache(all_auctions_scope())

    def replay(self, args: argparse.Namespace) -> None:
        self._release.require_sealed(args.source_release_id)
        # 목록을 주지 않으면 그 release의 상세 관측 전부가 대상이다(EAT-274). 저장소가 읽으므로
        # workflow parameter 상한에 걸리지 않고 사람이 나눌 일도 없다.
        observation_ids = (
            tuple(args.observation_id)
            if args.observation_id
            else self._release.detail_observation_ids(args.source_release_id)
        )
        self._release.require_observation_members(
            args.source_release_id, observation_ids
        )
        replay_observations(
            run_id=args.run_id,
            publication_id=args.publication_id,
            observation_ids=observation_ids,
            build_sha=args.build_sha,
            parser_version=args.parser_version,
            started_at=args.started_at,
            normalized_at=args.normalized_at,
            validated_at=args.validated_at,
            activated_at=args.activated_at,
            services=ReplayServices(
                replay_repository=self._replay,
                normalization_repository=self._normalization,
                publication_repository=self._publication,
                projection_repository=self._projection,
                store=self._store,
            ),
            on_tolerated=_log_tolerated,
        )

    def capture_reference(self, args: argparse.Namespace) -> Any:
        return capture_reference(
            ReferenceCapturePlan(
                run_id=args.run_id,
                source_release_id=args.source_release_id,
                source_id=args.source,
                dataset=args.dataset,
                release_name=args.release_name,
                build_sha=args.build_sha,
                parser_version=args.parser_version,
                as_of=args.as_of,
                started_at=args.started_at,
            ),
            ReferenceServices(
                http_client=self._reference_http,
                store=self._store,
                ingest_repository=self._ingest,
                release_repository=self._release,
            ),
        )

    def project_reference(self, args: argparse.Namespace) -> Any:
        self._release.require_sealed(args.source_release_id)
        self._release.require_observation_member(
            args.source_release_id, args.observation_id
        )
        with self._connection.transaction(), self._connection.cursor() as cursor:
            result = project_reference(
                cursor,
                store=self._store,
                source_id=args.source,
                dataset=args.dataset,
                source_release_id=args.source_release_id,
                observation_id=args.observation_id,
                source_version=args.release_name,
                projected_at=args.projected_at,
            )
            # 이 lane의 마지막 단계다. 여기서 닫지 않으면 run이 영원히 `running`으로 남는다(EAT-234).
            close_projection_run(
                cursor,
                run_id=args.run_id,
                ended_at=args.projected_at,
                published_count=1,
            )
            return result

    def capture_code_vocabulary(self, args: argparse.Namespace) -> Any:
        return capture_code_vocabulary(
            CodeVocabularyCapturePlan(
                run_id=args.run_id,
                source_release_id=args.source_release_id,
                release_name=args.release_name,
                build_sha=args.build_sha,
                parser_version=args.parser_version,
                as_of=args.as_of,
                started_at=args.started_at,
            ),
            CodeVocabularyServices(
                # 정부 파일용 client가 아니라 eaT client를 쓴다. 코드목록은 eaT의 검토된 헤더·warmup·
                # 재시도 정책 안에서 도는 같은 소스의 호출이다.
                http_client=self._http,
                store=self._store,
                ingest_repository=self._ingest,
                release_repository=self._release,
            ),
        )

    def project_code_vocabulary(self, args: argparse.Namespace) -> Any:
        self._release.require_sealed(args.source_release_id)
        self._release.require_observation_member(
            args.source_release_id, args.observation_id
        )
        with self._connection.transaction(), self._connection.cursor() as cursor:
            result = project_code_vocabulary_observation(
                cursor,
                store=self._store,
                source_release_id=args.source_release_id,
                observation_id=args.observation_id,
                parser_version=args.parser_version,
                projected_at=args.projected_at,
            )
            # 관측 하나가 곧 회차인 lane이라 발행 단계가 없다. 투영이 끝난 자리에서 run을 닫는다(EAT-234).
            close_projection_run(
                cursor,
                run_id=args.run_id,
                ended_at=args.projected_at,
                published_count=1,
            )
            return result

    def build_marts(self, args: argparse.Namespace) -> Any:
        marts = resolve_marts(
            requested=args.mart, run_mode=self._mart.run_mode(args.run_id)
        )
        return self._build_and_announce(
            marts,
            args,
            source_release_id=args.source_release_id,
            publication_id=args.publication_id,
            # 사람이 mart 이름을 대고 부르면 늘 새로 짓는다. 다시 지으려고 부른 것이기 때문이다.
            reuse_unchanged=not args.mart,
        )

    def build_history_marts(self, args: argparse.Namespace) -> Any:
        """예약 entrypoint다. 최신 발행을 아직 반영하지 않은 과거 기록 mart만 다시 만든다(ADR 0060).

        새 발행이 없으면 빈 결과로 성공한다 — 할 일이 없는 것이 정상 상태다. 발행 DAG는 이제 스냅샷만 만들므로
        회차 요약·낙찰률 분포가 새 발행을 따라가는 길은 이 명령 하나다. 밤 업체 예약은 같은 명령을 `--set firm`으로 불러
        업체 회차 mart만 만든다(ADR 0099 결정 3).
        """
        schedule = read_history_schedule(self._connection)
        marts = history_marts_to_build(
            schedule,
            calc_version=args.calc_version,
            marts=SCHEDULED_MART_SETS[getattr(args, "mart_set", "history")],
        )
        if not marts or schedule.latest is None:
            return ()
        return self._build_and_announce(
            marts,
            args,
            source_release_id=schedule.latest.source_release_id,
            publication_id=schedule.latest.publication_id,
        )

    def _build_and_announce(
        self,
        marts: tuple[MartName, ...],
        args: argparse.Namespace,
        *,
        source_release_id: Any,
        publication_id: Any,
        reuse_unchanged: bool = False,
    ) -> Any:
        def plan_for(mart_name: MartName) -> MartBuildPlan:
            return MartBuildPlan(
                mart_name=mart_name,
                source_release_id=source_release_id,
                publication_id=publication_id,
                calc_version=args.calc_version,
                builder_version=args.build_sha,
                parser_version=args.parser_version,
                region_scheme=region_scheme_for(mart_name, args.region_scheme),
                as_of=args.as_of,
                started_at=args.built_at,
                computed_at=args.built_at,
            )

        # 새로 지어도 같은 내용인 mart는 활성 build를 그대로 결과로 낸다(ADR 0133 결정 2). 활성 포인터가 움직이지 않으므로
        # 웹 캐시도 비우지 않는다.
        reused: tuple[MartBuildResult, ...] = ()
        if reuse_unchanged:
            reused = tuple(
                MartBuildResult(
                    mart_name=mart_name,
                    build_id=found.build_id,
                    row_count=found.row_count or 0,
                    status=found.status,
                )
                for mart_name in marts
                if (found := self._mart.reusable_build(plan_for(mart_name))) is not None
            )
        kept = {result.mart_name for result in reused}
        results = build_marts(
            marts=[name for name in marts if name not in kept],
            plan_for=plan_for,
            repository=self._mart,
        )
        # 활성 포인터가 이미 움직인 뒤다. 여기서 실패해도 전환을 되돌리지 않는다(ADR 0034·0036-3).
        self._revalidate_web_cache(mart_scope([result.mart_name for result in results]))
        return (*reused, *results)

    def _revalidate_web_cache(self, scope: Any) -> None:
        if self._notify_cache is not None:
            self._notify_cache(scope)

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        failure = False
        try:
            self._http.close()
        except Exception:  # noqa: BLE001 - provider detail은 composition 밖에 노출하지 않는다.
            failure = True
        if self._reference_http is not None:
            try:
                self._reference_http.close()
            except Exception:  # noqa: BLE001 - provider detail은 숨긴다.
                failure = True
        # 저장되지 않은 채 끝나는 것을 여기서 막는다. psycopg는 열린 transaction을 조용히 되돌리고
        # 닫으므로, 확인하지 않으면 단계가 exit 0으로 "성공"을 보고하면서 행은 하나도 남지 않는다.
        # 2026-09-17에 정시 수집이 22시간 그렇게 멈췄고 어떤 단계도 실패로 보이지 않았다(EAT-264).
        # 실수의 종류와 무관하게 이 자리 하나가 모든 명령의 조용한 롤백을 시끄러운 실패로 바꾼다.
        uncommitted = False
        try:
            uncommitted = (
                self._connection.info.transaction_status
                is not psycopg.pq.TransactionStatus.IDLE
            )
        except Exception:  # noqa: BLE001 - 이미 끊긴 연결은 아래 close가 판정한다.
            uncommitted = False
        try:
            self._connection.close()
        except Exception:  # noqa: BLE001 - DSN/provider detail은 숨긴다.
            failure = True
        if uncommitted:
            raise RuntimeError(
                "database work was left uncommitted; the command reported success "
                "but nothing was stored"
            ) from None
        if failure:
            raise RuntimeError("application resources could not be closed") from None

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        try:
            self.close()
        except RuntimeError as guard_error:
            if exc_value is None:
                raise
            # 이미 올라가는 예외가 진짜 원인이다. 가드의 판정은 버리지 않고 그 예외와 로그에 덧붙인다 —
            # 삼키면 "실패했고 트랜잭션도 남겼다"는 사실 중 뒤쪽이 사라진다.
            exc_value.add_note(f"while closing: {guard_error}")
            _log_event("close-guard-after-failure", reason=str(guard_error))


class _MonitoringRunner:
    """감시 한 회차에 필요한 것만 들고 있는 얇은 배선.

    왜 별도 객체인가: 감시는 수집 repository를 하나도 쓰지 않는다. Application에 질의·저장소·알림을
    따로 매달면 수집 조립과 감시 조립이 섞여 어느 쪽이 무엇을 쓰는지 흐려진다.
    """

    def __init__(
        self,
        *,
        connection: Any,
        state_store: Any,
        backup_lister: Any,
        screen_speed_store: Any,
        config: ApplicationSettings,
    ) -> None:
        self._connection = connection
        self._state_store = state_store
        self._backup_lister = backup_lister
        self._screen_speed_store = screen_speed_store
        self._config = config

    def _run_query(
        self, sql: str, parameters: Mapping[str, Any]
    ) -> list[dict[str, Any]]:
        # 읽기지만 transaction 블록 안에서 한다. 지금까지 이 경로가 안 죽은 것은 같은 회차의
        # _execute·_mutate가 뒤이어 commit해 close() 시점에 transaction이 이미 닫혀 있었기 때문이다.
        # 쓸 것이 하나도 없는 회차가 오면 EAT-273의 가드에 그대로 걸린다 — 우연에 기대지 않는다.
        # _execute·_mutate가 문장마다 commit하므로(ADR 0054) 여기 올 때 연결은 늘 비어 있어야 한다.
        require_idle(
            self._connection,
            message="monitoring query requires an idle connection",
            error_type=RuntimeError,
        )
        with self._connection.transaction(), self._connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(sql, parameters)
            return list(cursor.fetchall())

    def _notify(self, text: str) -> None:
        token = self._config.telegram_bot_token
        chat_id = self._config.telegram_chat_id
        if token is None or chat_id is None:
            raise RuntimeError("감시 알림 대상이 없습니다.")
        send_telegram(token=token.get_secret_value(), chat_id=chat_id, text=text)

    def _fetch_workflow_runs(
        self, expectation: WorkflowExpectation
    ) -> list[Mapping[str, Any]]:
        """GitHub 공개 API에서 최근 회차만 읽는다. 저장소가 공개라 인증 헤더가 없다.

        `per_page`를 작게 두는 이유는 판정에 최신 회차와 그 앞의 끝난 회차 하나면 충분하기 때문이다.
        `exclude_pull_requests`는 PR 회차를 빼 원격 main의 판정에 다른 branch가 섞이지 않게 한다.
        """
        repository = self._config.github_repository
        parameters: dict[str, Any] = {"per_page": 5, "exclude_pull_requests": "true"}
        if expectation.branch is not None:
            parameters["branch"] = expectation.branch
        response = httpx.get(
            f"https://api.github.com/repos/{repository}"
            f"/actions/workflows/{expectation.workflow_file}/runs",
            params=parameters,
            headers={"Accept": "application/vnd.github+json"},
            timeout=20.0,
        )
        response.raise_for_status()
        payload = response.json()
        runs = payload.get("workflow_runs") if isinstance(payload, Mapping) else None
        return [run for run in runs or () if isinstance(run, Mapping)]

    def _list_cluster_resources(self, path: str) -> list[Mapping[str, Any]]:
        """클러스터 안에서 Kubernetes API 목록을 읽는다. 감시 ServiceAccount에는 읽기 Role만 붙어 있다."""
        return InClusterApi().list_items(path)

    def _list_backup_objects(
        self, expectation: BackupExpectation
    ) -> list[BackupObject]:
        return self._backup_lister.list(expectation.prefix)

    def _newest_backup(self) -> datetime | None:
        objects = self._backup_lister.list(BACKUP_EXPECTATIONS[0].prefix)
        return max((item.last_modified for item in objects), default=None)

    @staticmethod
    def _probe_http(url: str) -> int:
        # 리다이렉트를 따라가지 않는다. kubelet readinessProbe처럼 3xx도 응답한 것으로 보고, 따라가다 로그인
        # 화면 같은 다른 경로의 실패를 이 Service의 실패로 섞지 않는다.
        return httpx.get(url, timeout=10.0, follow_redirects=False).status_code

    @staticmethod
    def _query_metrics(promql: str) -> Mapping[str, Any]:
        # 지표 저장소가 오류 본문을 200으로 돌려주는 경우도 있어 status까지 본다. 실패는 그 줄만 "확인 못 함"이 된다.
        response = httpx.get(METRICS_QUERY_URL, params={"query": promql}, timeout=10.0)
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, Mapping) or payload.get("status") != "success":
            raise ValueError(f"지표 질의 실패: {promql}")
        return payload

    def _status_sources(self) -> StatusSources:
        return StatusSources(
            list_resources=self._list_cluster_resources,
            probe_http=self._probe_http,
            newest_backup=self._newest_backup,
            query_metrics=self._query_metrics,
        )

    def _probes(self) -> tuple[ViolationProbe, ...]:
        probes: list[ViolationProbe] = [
            lambda: evaluate_backups(self._list_backup_objects),
            lambda: evaluate_cluster(self._list_cluster_resources),
            lambda: evaluate_screen_speed(self._screen_speed_store.read),
        ]
        if self._config.github_repository is not None:
            probes.append(lambda: evaluate_workflows(self._fetch_workflow_runs))
        return tuple(probes)

    def _execute(self, sql: str, parameters: Mapping[str, Any]) -> None:
        # 회차 지표 한 행. 연결은 autocommit이 아니므로 여기서 commit해야 행이 남는다 — 읽기 질의
        # (_run_query)는 commit이 필요 없어 그쪽에는 없다.
        with self._connection.cursor() as cursor:
            cursor.execute(sql, parameters)
        self._connection.commit()

    def _mutate(self, sql: str, parameters: Mapping[str, Any]) -> list[dict[str, Any]]:
        # 위반 표 쓰기. `returning`이 있으면 그 행을 돌려주고, 없으면 빈 목록이다. 문장마다 commit하는 이유는
        # 한 회차 안에서 insert한 id를 다음 문장이 바로 참조하고, 회차가 중간에 죽어도 그때까지의 기록은
        # 남아야 하기 때문이다 — 기록이 없는 것보다 반쪽 기록이 낫다(ADR 0054).
        with self._connection.cursor(row_factory=dict_row) as cursor:
            cursor.execute(sql, parameters)
            rows = list(cursor.fetchall()) if cursor.description else []
        self._connection.commit()
        return rows

    def _ledger(self) -> PostgresViolationLedger:
        environment = self._config.environment_name
        ledger = PostgresViolationLedger(
            query=self._run_query, mutate=self._mutate, environment=environment
        )
        # R2 문서 시절의 열린 위반을 표가 비어 있을 때 한 번만 옮긴다(ADR 0054 결정 3). 처음 본 시각만
        # 아는 값이고, 그것을 잃으면 "5일째"가 "방금"이 된다. 그 뒤로 R2 문서는 읽지도 쓰지도 않는다.
        if ledger.is_empty():
            inherited = decode_state(self._state_store.read())
            if inherited:
                ledger.import_open(inherited, now=datetime.now(UTC))
        return ledger

    def run(self) -> MonitoringResult:
        result = run_expectation_check(
            run_query=self._run_query,
            ledger=self._ledger(),
            notify=self._notify,
            environment=self._config.environment_name,
            probes=self._probes(),
            record_round=lambda metrics: record_round(self._execute, metrics),
            status_sources=self._status_sources(),
        )
        # 운영 알림은 위반 회차가 끝난 뒤에 보낸다. 위반 판정이 운영 사건 질의의 실패에 막히지 않게 하고, 그래도 실패는 예외로 올려 아래
        # 심장박동에 닿지 않게 한다 — 새 고객이 조용히 묻히는 것을 바깥이 안다.
        origin = self._config.public_web_origin
        operator = run_operator_alerts(
            ledger=OperatorAlertLedger(
                query=self._run_query,
                mutate=self._mutate,
                environment=self._config.environment_name,
            ),
            notify=self._notify,
            origin=str(origin) if origin is not None else None,
            now=datetime.now(UTC),
        )
        result = replace(
            result,
            operator_new_customers=operator.new_customers,
            operator_morning_sent=operator.morning_sent,
        )
        # 회차가 끝까지 끝난 뒤에만 밖에 신호를 보낸다. 위에서 예외가 나면(텔레그램 전송 실패, 상태 문서
        # 기록 실패) 여기에 닿지 않고, 그러면 바깥이 신호 끊김으로 알린다 — 그것이 의도다.
        url = self._config.heartbeat_url
        outcome = beat(url.get_secret_value() if url is not None else None)
        return replace(result, heartbeat=outcome)


def _build_monitoring(
    config: ApplicationSettings, connection: Any
) -> _MonitoringRunner | None:
    if config.telegram_bot_token is None or config.telegram_chat_id is None:
        return None
    def json_document(key: str) -> R2StateStore:
        return R2StateStore(
            endpoint_url=str(config.r2_endpoint_url),
            bucket=config.r2_bucket,
            access_key_id=config.r2_access_key_id.get_secret_value(),
            secret_access_key=config.r2_secret_access_key.get_secret_value(),
            key=key,
        )

    backup_lister = R2BackupLister(
        endpoint_url=str(config.r2_endpoint_url),
        bucket=config.r2_bucket,
        access_key_id=config.r2_access_key_id.get_secret_value(),
        secret_access_key=config.r2_secret_access_key.get_secret_value(),
    )
    return _MonitoringRunner(
        connection=connection,
        state_store=json_document(
            f"monitoring/{config.environment_name}/expectation-state.json"
        ),
        backup_lister=backup_lister,
        screen_speed_store=json_document(screen_speed_key(config.environment_name)),
        config=config,
    )


def build_application(config: ApplicationSettings) -> Application:
    dsn = config.database_url.get_secret_value()
    connection: Any = None
    http_client: Any = None
    reference_client: Any = None
    store: Any = None
    # 전송 위에서 요청 수를 센다. 감시 회차 줄의 `source_calls`가 이 값이고, 다른 명령에서는 읽지 않는다.
    counting = CountingTransport(httpx.HTTPTransport())
    construction_failure: ApplicationConfigurationError | None = None
    try:
        connection = psycopg.connect(dsn)
        timeout = httpx.Timeout(
            connect=config.source_connect_timeout_seconds,
            read=config.source_read_timeout_seconds,
            write=config.source_write_timeout_seconds,
            pool=config.source_pool_timeout_seconds,
        )
        http_client = EatHttpClient(
            timeout=timeout, retry_policy=_retry_policy(config), transport=counting
        )
        reference_client = build_reference_client(timeout)
        store = R2RawObjectStore(
            R2Settings(
                endpoint_url=config.r2_endpoint_url,
                bucket=config.r2_bucket,
                access_key_id=config.r2_access_key_id,
                secret_access_key=config.r2_secret_access_key,
            )
        )
    except Exception as cause:  # noqa: BLE001 - provider 예외 객체는 여기서 닫고 이름만 옮긴다.
        construction_failure = ApplicationConfigurationError(cause)
        for resource in (http_client, reference_client, connection):
            if resource is not None:
                _close_ignoring_error(resource)
    if construction_failure is not None:
        construction_failure.__context__ = None
        raise construction_failure from None
    return Application(
        connection=connection,
        http_client=http_client,
        raw_store=store,
        monitoring=_build_monitoring(config, connection),
        ingest_repository=PsycopgObservationRepository(connection),
        release_repository=PsycopgSourceReleaseRepository(connection),
        hold_repository=PsycopgSourceHoldRepository(connection),
        watch_repository=PsycopgWatchRepository(connection),
        sent_requests=lambda: counting.sent,
        watch_heartbeat=_watch_heartbeat(config),
        normalization_repository=PsycopgNormalizationRepository(connection),
        publication_repository=PsycopgPublicationRepository(connection),
        replay_repository=PsycopgReplayRunRepository(connection),
        projection_repository=PsycopgCanonicalProjectionRepository(
            connection,
            lambda: psycopg.connect(dsn),
            commit_batch_size=config.publication_projection_batch_size,
        ),
        learned_pick_store=PsycopgLearnedPickStore(connection, lambda: psycopg.connect(dsn)),
        value_check_store=PsycopgValueCheckStore(connection, lambda: psycopg.connect(dsn)),
        mart_repository=PsycopgMartBuildRepository(
            connection,
            lambda: psycopg.connect(dsn),
            {
                "org_round_summary": fill_org_round_summary,
                "win_rate_distribution_monthly": fill_win_rate_distribution,
                "open_auction_snapshot": open_auction_snapshot_filler(store),
                "eligibility_round": fill_eligibility_round,
                "firm_round_entry": fill_firm_round_entry,
            },
            reusable={
                "open_auction_snapshot": partial(reusable_open_snapshot, store=store)
            },
        ),
        reference_http_client=reference_client,
        notify_cache=partial(
            revalidate_web_cache, target=_web_cache_target(config), client=httpx
        ),
        page_budget=config.source_page_budget,
    )


def _select_watch_new(watch: PsycopgWatchRepository, external_bid_ids: tuple[str, ...]) -> tuple[str, ...]:
    return watch.select_new(source_system=EAT_SOURCE, external_bid_ids=external_bid_ids)


def _report_watch_failure(key: str, category: str, error: Exception) -> None:
    """감시 회차 안의 실패를 한 줄 JSON으로 남긴다. 예외 문구는 남기지 않는다 — provider 상세와 비밀값이 실릴 수 있다."""
    print(
        json.dumps(
            {"event": "watch-stage-failed", "item": key, "failure_category": category, "error": type(error).__name__},
            sort_keys=True,
            separators=(",", ":"),
        ),
        file=sys.stderr,
    )


def _web_cache_target(config: ApplicationSettings) -> WebCacheTarget | None:
    """왜: 둘 중 하나만 있는 설정은 "무효화를 켜려다 만 상태"다. 반쪽 설정으로 401을 반복해서
    남기는 것보다 켜지 않은 것으로 보는 편이 운영에서 읽기 쉽다."""
    if config.web_internal_url is None or config.cache_revalidate_token is None:
        return None
    return WebCacheTarget(
        base_url=str(config.web_internal_url), token=config.cache_revalidate_token
    )


def _watch_heartbeat(config: ApplicationSettings) -> Any:
    url = config.watch_heartbeat_url
    if url is None:
        return None
    return partial(beat, url.get_secret_value())


def _retry_policy(config: ApplicationSettings) -> TransientRetryPolicy:
    """왜: 초 단위 환경변수를 단위 있는 duration으로 바꾸는 자리는 이 조립 경계 하나뿐이다.
    아래 계층에는 숫자가 아니라 timedelta만 내려간다."""
    return TransientRetryPolicy(
        max_attempts=config.source_retry_max_attempts,
        initial_backoff=timedelta(seconds=config.source_retry_initial_backoff_seconds),
        backoff_multiplier=config.source_retry_backoff_multiplier,
        max_total_backoff=timedelta(
            seconds=config.source_retry_max_total_backoff_seconds
        ),
    )


def _close_ignoring_error(resource: Any) -> None:
    try:
        resource.close()
    except Exception:  # noqa: BLE001 - cleanup 상세를 provider 실패에 붙이지 않는다.
        return


def _rollback_after_failure(connection: Any, error: Exception, method_name: str) -> None:
    """실패한 명령이 남긴 트랜잭션을 되감고, 그 사실을 원래 예외에 덧붙인다. 원래 예외는 바꾸지 않는다."""
    try:
        leftover = rollback_leftover(connection)
    except Exception as rollback_error:  # noqa: BLE001 - 되감기 실패가 원래 원인을 덮으면 안 된다.
        # 예외 문장에는 DSN 같은 provider 상세가 실릴 수 있어 클래스 이름만 남긴다.
        reason = f"rollback failed: {type(rollback_error).__name__}"
        error.add_note(f"after command {method_name} failed, {reason}")
        _log_event("rollback-after-failure-failed", command=method_name, reason=reason)
        return
    if leftover is not None:
        error.add_note(
            f"command {method_name} failed with a {leftover.name} transaction open; "
            "it was rolled back"
        )
        _log_event(
            "transaction-rolled-back-after-failure",
            command=method_name,
            status=leftover.name,
        )


def _log_event(event: str, **fields: str) -> None:
    """트랜잭션 경계에서 본 사실을 stderr 한 줄 JSON으로 남긴다. stdout은 machine result의 자리라 쓰지 않는다."""
    print(
        json.dumps(
            {"event": event, **fields}, sort_keys=True, separators=(",", ":")
        ),
        file=sys.stderr,
    )
