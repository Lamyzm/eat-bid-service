/**
 * @module 책임: 공고마다 게시·감지·raw·발행·보임·값 시각을 묶는 `monitoring.auction_latency` view 하나를 소유한다.
 *
 * 왜 view인가: 지연은 다른 사실의 차이라 저장하면 원 사실과 어긋날 자리가 하나 더 생긴다(ADR 0092 Consequences,
 * ADR 0115 결정 2). 평가기와 관제 화면이 같은 정의를 읽도록 여기 하나만 둔다.
 *
 * 왜 최근 7일인가: 평가기는 2분~15분마다 읽는다. 큰 표(`raw_observation`·`publication_record`·mart 줄)를 첫 감지 7일
 * 창의 공고로 먼저 좁혀야 질의가 회차 길이 안에 끝난다. 7일은 열린 공고 스냅숏 build의 보존 기간과 같다 — 그보다
 * 오래되면 "처음 보인 시각"의 근거 build가 회수돼 늦은 값이 나온다.
 *
 * 시작점 규칙(`start_basis`): 첫 감지 전에 이미 상세를 받은 공고는 `pre-existing`으로 뺀다. 그 밖에는 게시 시각(`posted_at`)이 첫 감지보다 늦지 않으면 그것, 아니면 직전 회차가 창 안에 두고도
 * 못 봤을 때 그 직전 회차 시작, 창 밖이었으면 `outside-window`로 표본에서 뺀다. 어느 쪽이든 입찰 시작일 00:00 KST보다
 * 이르지 않게 민다(ADR 0115 결정 1). 게시 시각을 쓸지는 #634 측정이 가르며, 바뀌면 이 view를 새 마이그레이션으로 고친다.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { monitoringSchema } from "../namespaces.js";

export const AUCTION_LATENCY_START_BASES = ["pre-existing", "posted", "prior-run", "outside-window", "unknown"] as const;

export const auctionLatency = monitoringSchema
  .view("auction_latency", {
    sourceSystem: varchar("source_system", { length: 64 }).notNull(),
    externalBidId: text("external_bid_id").notNull(),
    // core에 아직 앉지 않은 공고는 null이다. 감지됐지만 발행 전인 공고도 지연 표본에 남아야 늦음이 보인다.
    auctionAttemptId: bigint("auction_attempt_id", { mode: "bigint" }),
    firstRunId: uuid("first_run_id").notNull(),
    firstRunMode: varchar("first_run_mode", { length: 32 }).notNull(),
    firstListedAt: timestamp("first_listed_at", { withTimezone: true }).notNull(),
    bidOpenedAt: timestamp("bid_opened_at", { withTimezone: true }),
    priorRunId: uuid("prior_run_id"),
    priorRunStartedAt: timestamp("prior_run_started_at", { withTimezone: true }),
    priorInWindow: boolean("prior_in_window"),
    // 그 회차의 개정본 가운데 가장 이른 원천 등록 시각이다. eat-v7 전 해석이면 null이다.
    postedAt: timestamp("posted_at", { withTimezone: true }),
    // 발행된 개정본을 낳은 상세 raw의 가장 이른 저장 시각이다.
    firstRawAt: timestamp("first_raw_at", { withTimezone: true }),
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    // 그 회차가 처음 실린 열린 공고 스냅숏 build의 활성화 시각이다. 결정 7 전의 "공고가 보임"이다.
    firstVisibleAt: timestamp("first_visible_at", { withTimezone: true }),
    // 그 회차의 값 줄이 처음 실린 값 build의 활성화 시각이다. 결정 5 전의 "값이 보임"이며 업체 구분 없이 가장 이르다.
    firstValuedAt: timestamp("first_valued_at", { withTimezone: true }),
    startBasis: varchar("start_basis", { length: 16, enum: AUCTION_LATENCY_START_BASES }).notNull(),
    // 시작점이다. `pre-existing`·`outside-window`·`unknown`이면 null이라 표본에서 빠진다.
    startAt: timestamp("start_at", { withTimezone: true }),
  })
  .as(sql`
    with recent as (
      select seen.*
        from ingest.attempt_first_seen as seen
       where seen.first_listed_at >= now() - interval '7 days'
    ),
    attempt_facts as (
      select recent.source_system,
             recent.external_bid_id,
             attempt.auction_attempt_id,
             (select min(revision.posted_at)
                from core.auction_revision as revision
               where revision.auction_attempt_id = attempt.auction_attempt_id) as posted_at,
             (select min(observation.fetched_at)
                from core.auction_revision as revision
                join ingest.raw_observation as observation
                  on observation.observation_id = revision.observation_id
               where revision.auction_attempt_id = attempt.auction_attempt_id) as first_raw_at,
             (select min(publication.activated_at)
                from core.auction_revision as revision
                join ingest.publication_record as record
                  on record.normalized_record_id = revision.normalized_record_id
                join ingest.publication as publication
                  on publication.publication_id = record.publication_id
               where revision.auction_attempt_id = attempt.auction_attempt_id
                 and publication.activated_at is not null) as first_published_at,
             (select min(build.activated_at)
                from mart.open_auction_snapshot as snapshot
                join mart.build as build on build.build_id = snapshot.build_id
               where snapshot.auction_attempt_id = attempt.auction_attempt_id
                 and build.activated_at is not null) as first_visible_at,
             (select min(build.activated_at)
                from mart.learned_pick_value as value
                join mart.build as build on build.build_id = value.build_id
               where value.auction_attempt_id = attempt.auction_attempt_id
                 and build.activated_at is not null) as first_valued_at
        from recent
        left join core.auction_attempt as attempt
          on attempt.source_system = recent.source_system
         and attempt.external_bid_id = recent.external_bid_id
    ),
    based as (
      select recent.source_system,
             recent.external_bid_id,
             facts.auction_attempt_id,
             recent.first_run_id,
             first_run.mode as first_run_mode,
             recent.first_listed_at,
             recent.bid_opened_at,
             recent.prior_run_id,
             prior_run.started_at as prior_run_started_at,
             recent.prior_in_window,
             facts.posted_at,
             facts.first_raw_at,
             facts.first_published_at,
             facts.first_visible_at,
             facts.first_valued_at,
             -- 입찰 시작일 00:00 KST. 목록 창이 날짜 단위라 시작 시각이 아니라 시작일을 쓴다(ADR 0115 결정 1).
             (date_trunc('day', recent.bid_opened_at at time zone 'Asia/Seoul')
                at time zone 'Asia/Seoul') as bid_open_day_at,
             case
               -- 상세 raw가 첫 감지보다 먼저 있으면 이 표가 생기기 전부터 알던 공고다. 배포 첫 회차가 열린 공고 전부를
               -- "방금 처음 봄"으로 적으므로 이 표본을 빼지 않으면 첫 주 지연이 0에 가깝게 잡힌다.
               when facts.first_raw_at < recent.first_listed_at then 'pre-existing'
               when facts.posted_at is not null and facts.posted_at <= recent.first_listed_at then 'posted'
               when recent.prior_in_window then 'prior-run'
               when recent.prior_in_window = false then 'outside-window'
               else 'unknown'
             end as start_basis
        from recent
        join attempt_facts as facts
          on facts.source_system = recent.source_system
         and facts.external_bid_id = recent.external_bid_id
        join ingest.run as first_run on first_run.run_id = recent.first_run_id
        left join ingest.run as prior_run on prior_run.run_id = recent.prior_run_id
    )
    select source_system, external_bid_id, auction_attempt_id, first_run_id, first_run_mode,
           first_listed_at, bid_opened_at, prior_run_id, prior_run_started_at, prior_in_window,
           posted_at, first_raw_at, first_published_at, first_visible_at, first_valued_at,
           start_basis,
           case start_basis
             when 'posted' then greatest(posted_at, coalesce(bid_open_day_at, posted_at))
             when 'prior-run' then greatest(prior_run_started_at, coalesce(bid_open_day_at, prior_run_started_at))
           end as start_at
      from based
  `);
