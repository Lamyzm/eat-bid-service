"""모듈 책임: 앞 build 뒤에 명단을 처음 실은 정기 수집의 발행 시각을 공고마다 찾는 CTE를 소유한다(ADR 0140).

서버는 build가 읽은 뒤에 발행된 결과를 core에서 바로 읽고 그 발행 시각을 `결과가 처음 보인 시각`으로 낸다. 다음 build가 같은 회차에
자기 활성화 시각을 적으면 이미 본 결과가 새 결과로 다시 나온다. 그래서 빌더도 같은 발행 시각을 적는다. 서버의 같은 규칙은
`apps/server/src/platform/database/round-summary/round-summary-source.ts`에 있다.
"""

from __future__ import annotations

# 결과를 싣는 정기 수집의 모드다. 재처리(`replay`)와 백필(`backfill`)이 실은 명단은 서버가 다음 build까지 보이지 않으므로 넣지 않는다.
RESULT_COLLECTION_MODES: tuple[str, ...] = (
    "poll-results",
    "poll-open",
    "daily-reconcile",
)
# 발행 시각은 마지막 묶음을 커밋한 시각이고 발행 상태는 그보다 조금 늦게 바뀐다. 앞 build가 읽은 시각에 걸친 발행이 빠지지 않게 이만큼
# 앞에서부터 본다.
READ_MARGIN = "10 minutes"

_MODES = ", ".join(f"'{mode}'" for mode in RESULT_COLLECTION_MODES)

# `previous(build_id, read_at)`가 앞에 있어야 한다. 앞 활성 build가 없으면 `read_at`이 null이라 줄이 없다.
#
# 반영 중인 발행(`projecting`)도 본다. 묶음마다 커밋하므로 이 build가 그 발행의 명단을 이미 읽었을 수 있고, 그때 시각은 읽는 순간까지의
# 마지막 묶음이다. `activated_at`은 묶음을 반영하기 전에 정한 시각이라 `projection_progressed_at`과 견줘 늦은 쪽을 쓴다. 이 열이 생기기 전의
# 발행은 묶음 시각이 null이고 `greatest`는 null을 건너뛴다. 밀리초에서 자르는 까닭은 API와 화면의 확인 시각이 밀리초라서다.
#
# `offset 0`은 발행에서 구성원, 구성원에서 개정본으로 색인을 따라가는 순서를 지킨다. 없으면 개정본 표 전체를 읽는 계획이 나온다.
RESULT_ARRIVAL_CTE = f"""
arrival as materialized (
  select revision.auction_attempt_id,
         min(published.published_at) as published_at
    from (
      select publication.publication_id,
             date_trunc(
               'milliseconds',
               greatest(publication.activated_at, publication.projection_progressed_at)
             ) as published_at
        from previous
        join ingest.publication as publication
          on publication.status in ('projecting', 'published')
         and greatest(publication.activated_at, publication.projection_progressed_at)
             >= previous.read_at - interval '{READ_MARGIN}'
        join ingest.run as run
          on run.run_id = publication.run_id
         and run.mode in ({_MODES})
    ) as published
    cross join lateral (
      select member.normalized_record_id
        from ingest.publication_record as member
       where member.publication_id = published.publication_id
      offset 0
    ) as member
    cross join lateral (
      select observed.auction_attempt_id
        from core.auction_revision as observed
       where observed.normalized_record_id = member.normalized_record_id
         and observed.roster_submission_count > 0
      offset 0
    ) as revision
   group by revision.auction_attempt_id
)
"""
