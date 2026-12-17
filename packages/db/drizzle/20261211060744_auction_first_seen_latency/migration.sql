CREATE TABLE "ingest"."attempt_first_seen" (
	"source_system" varchar(64),
	"external_bid_id" text,
	"first_run_id" uuid NOT NULL,
	"first_observation_id" bigint NOT NULL,
	"first_listed_at" timestamp with time zone NOT NULL,
	"bid_opened_at" timestamp with time zone,
	"prior_run_id" uuid,
	"prior_in_window" boolean,
	CONSTRAINT "attempt_first_seen_pkey" PRIMARY KEY("source_system","external_bid_id"),
	CONSTRAINT "attempt_first_seen_prior_window_needs_prior_run" CHECK ("prior_in_window" is null or "prior_run_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "core"."auction_revision" ADD COLUMN "posted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "publication_record_normalized_record_idx" ON "ingest"."publication_record" ("normalized_record_id");--> statement-breakpoint
CREATE INDEX "attempt_first_seen_listed_idx" ON "ingest"."attempt_first_seen" ("first_listed_at");--> statement-breakpoint
ALTER TABLE "ingest"."attempt_first_seen" ADD CONSTRAINT "attempt_first_seen_first_run_fkey" FOREIGN KEY ("first_run_id") REFERENCES "ingest"."run"("run_id");--> statement-breakpoint
ALTER TABLE "ingest"."attempt_first_seen" ADD CONSTRAINT "attempt_first_seen_prior_run_fkey" FOREIGN KEY ("prior_run_id") REFERENCES "ingest"."run"("run_id");--> statement-breakpoint
ALTER TABLE "ingest"."attempt_first_seen" ADD CONSTRAINT "attempt_first_seen_first_observation_fkey" FOREIGN KEY ("first_observation_id") REFERENCES "ingest"."raw_observation"("observation_id");--> statement-breakpoint
CREATE VIEW "monitoring"."auction_latency" AS (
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
  );