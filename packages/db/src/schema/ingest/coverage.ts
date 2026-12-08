import { sql } from "drizzle-orm";
import { bigint, boolean, text } from "drizzle-orm/pg-core";

import { ingestSchema } from "../namespaces.js";

/**
 * 백필이 어느 창까지, 어느 단계까지 갔는지를 `ingest` 사실에서 파생한다. 진도를 따로 저장하지 않는
 * 이유는 같은 질문에 답하는 자리가 둘이 되면 언젠가 어긋나고, 어긋난 순간 그것을 알아낼 방법이 다시
 * 없어지기 때문이다(ADR 0052 결정 2).
 *
 * 정의를 여기 하나만 두는 이유는 소비자가 둘이기 때문이다. 전진 판단을 하는 dataplane과 크롤러
 * 대시보드가 같은 SQL을 각자 적으면 한쪽만 고쳐지는 날이 온다.
 *
 * 열이 단계를 따르는 이유는 어느 단계에 일이 남았는지가 곧 무엇을 해야 하는지이기 때문이다. 하나의
 * 진행률로 접으면 발행만 남은 창(소스 호출 0)과 아직 받지 않은 창(창 하나에 한 시간)을 구분하지
 * 못한다(ADR 0052 결정 3).
 *
 * 세는 단위는 공고 아이디다. 릴리스가 같은 창을 여러 번 덮으므로 요청 단위를 더하면 중복된다. 그리고
 * 목록과 상세는 서로 다른 run에 기록되므로(`discover --detail-run-id`) 릴리스를 거쳐 이어야 한다 —
 * run으로 직접 이으면 상세가 0으로 보인다.
 */
export const backfillCoverage = ingestSchema
  .view("backfill_coverage", {
    windowStart: text("window_start").notNull(),
    windowEnd: text("window_end").notNull(),
    discoveredIds: bigint("discovered_ids", { mode: "bigint" }).notNull(),
    capturedIds: bigint("captured_ids", { mode: "bigint" }).notNull(),
    uncapturedIds: bigint("uncaptured_ids", { mode: "bigint" }).notNull(),
    normalizedIds: bigint("normalized_ids", { mode: "bigint" }).notNull(),
    publishedIds: bigint("published_ids", { mode: "bigint" }).notNull(),
    // 발행이 원장에 적고 뺀 공고 아이디 수(ADR 0061 결정 6). 발행 수에 섞지 않고 따로 든다 — 섞으면 화면과
    // 전진이 "다 들어왔다"와 "빼고 다 들어왔다"를 구분하지 못한다.
    excludedIds: bigint("excluded_ids", { mode: "bigint" }).notNull(),
    // 제외된 관측 가운데 아직 어느 revision도 만들지 못한 것이 있는 공고 아이디 수. 계약을 고친 뒤 재파싱이
    // 채울 대상이며 기대와 replay 후보가 이 값을 읽는다(ADR 0061 결정 5). 같은 공고의 옛 revision이 공개돼
    // 있어도 새 관측이 빠졌으면 여기 남는다.
    unresolvedExclusions: bigint("unresolved_exclusions", { mode: "bigint" }).notNull(),
    // 모든 공고가 revision을 가졌거나 발행 원장에 제외로 적혔으면 참이다(ADR 0061 결정 5). 기록된 제외는
    // 정산된 결손이라 전진이 그 창을 매시 다시 받지 않는다. 제외가 0이면 이전 정의와 같다.
    isComplete: boolean("is_complete").notNull(),
    // 이 창의 release 가운데 발행이 failed로 끝난 것의 수. 격리가 있어 validate가 거부한 창은 다시 받아도
    // 같은 자리에서 다시 죽으므로 전진이 그 창을 고르면 안 된다 — 파서를 고친 뒤 replay가 답이다
    // (2026-09-16 2026-03 창이 매시 재수집·재실패, EAT-235). replay가 성공하면 is_complete가 참이 된다.
    failedPublications: bigint("failed_publications", { mode: "bigint" }).notNull(),
    // 이 창의 release 가운데 core에 회차 묶음으로 반영 중(`projecting`)인 발행 수(ADR 0084 결정 1). 반영된 회차는
    // 각각 완결이라 is_complete는 지금처럼 revision으로만 판정한다 — 반영 중을 미완으로 세면 버려진 반영 하나가 그
    // 창을 영원히 재처리 후보로 붙든다. 이 열은 "끝났지만 활성화 전"과 "반영 도중"을 대시보드가 가르게 한다.
    projectingPublications: bigint("projecting_publications", { mode: "bigint" }).notNull(),
  })
  .as(sql`
    with window_release as (
      select distinct
             (u.request_params ->> 'P_BID_BGNG_DT') as window_start,
             (u.request_params ->> 'P_BID_END_DT')  as window_end,
             sr.source_release_id
        from ingest.request_unit u
        join ingest.source_release_run sr on sr.run_id = u.run_id
       where u.endpoint = 'bid-list'
         and u.request_params ? 'P_BID_BGNG_DT'
         and u.request_params ? 'P_BID_END_DT'
    ),
    failed_publication as (
      select w.window_start,
             w.window_end,
             count(distinct p.publication_id) as failed_publications
        from window_release w
        join ingest.source_release_run sr on sr.source_release_id = w.source_release_id
        join ingest.publication p on p.run_id = sr.run_id and p.status = 'failed'
       group by w.window_start, w.window_end
    ),
    projecting_publication as (
      select w.window_start,
             w.window_end,
             count(distinct p.publication_id) as projecting_publications
        from window_release w
        join ingest.source_release_run sr on sr.source_release_id = w.source_release_id
        join ingest.publication p on p.run_id = sr.run_id and p.status = 'projecting'
       group by w.window_start, w.window_end
    ),
    excluded_observation as (
      select x.observation_id,
             bool_or(rev.auction_revision_id is not null) as resolved
        from (
          select distinct e.observation_id
            from ingest.publication_exclusion e
            join ingest.publication p on p.publication_id = e.publication_id and p.status = 'published'
        ) x
        left join ingest.normalized_record nr on nr.observation_id = x.observation_id
        left join core.auction_revision rev on rev.normalized_record_id = nr.normalized_record_id
       group by x.observation_id
    ),
    detail as (
      select w.window_start,
             w.window_end,
             (u.request_params ->> 'ELCTRN_BID_ID') as external_bid_id,
             u.status,
             nr.normalized_record_id,
             rev.auction_revision_id,
             xo.observation_id as excluded_observation_id,
             xo.resolved as exclusion_resolved
        from window_release w
        join ingest.source_release_run sr on sr.source_release_id = w.source_release_id
        join ingest.request_unit u on u.run_id = sr.run_id and u.endpoint = 'bid-detail'
        left join ingest.raw_observation o on o.request_unit_id = u.request_unit_id
        left join ingest.normalized_record nr on nr.observation_id = o.observation_id
        left join core.auction_revision rev on rev.normalized_record_id = nr.normalized_record_id
        left join excluded_observation xo on xo.observation_id = o.observation_id
    ),
    rolled as (
      select window_start,
             window_end,
             external_bid_id,
             bool_or(status = 'captured') as captured,
             bool_or(normalized_record_id is not null) as normalized,
             bool_or(auction_revision_id is not null) as published,
             bool_or(excluded_observation_id is not null) as excluded,
             bool_or(excluded_observation_id is not null and not exclusion_resolved) as unresolved_exclusion
        from detail
       group by window_start, window_end, external_bid_id
    )
    select r.window_start,
           r.window_end,
           count(*) as discovered_ids,
           count(*) filter (where r.captured) as captured_ids,
           count(*) filter (where not r.captured) as uncaptured_ids,
           count(*) filter (where r.normalized) as normalized_ids,
           count(*) filter (where r.published) as published_ids,
           count(*) filter (where r.excluded) as excluded_ids,
           count(*) filter (where r.unresolved_exclusion) as unresolved_exclusions,
           count(*) filter (where r.published or r.excluded) = count(*) as is_complete,
           coalesce(max(f.failed_publications), 0) as failed_publications,
           coalesce(max(pp.projecting_publications), 0) as projecting_publications
      from rolled r
      left join failed_publication f
        on f.window_start = r.window_start and f.window_end = r.window_end
      left join projecting_publication pp
        on pp.window_start = r.window_start and pp.window_end = r.window_end
     group by r.window_start, r.window_end
  `);
