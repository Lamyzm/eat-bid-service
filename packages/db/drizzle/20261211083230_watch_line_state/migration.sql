CREATE TABLE "ingest"."attempt_watch_call" (
	"source_system" varchar(64),
	"external_bid_id" text,
	"failed_count" integer NOT NULL,
	"last_run_id" uuid NOT NULL,
	"last_observation_id" bigint NOT NULL,
	"last_reason_code" varchar(64) NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "attempt_watch_call_pkey" PRIMARY KEY("source_system","external_bid_id"),
	CONSTRAINT "attempt_watch_call_count_positive" CHECK ("failed_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "ingest"."watch_control" (
	"line" varchar(32) PRIMARY KEY,
	"paused_at" timestamp with time zone,
	"paused_until" timestamp with time zone,
	"paused_by" text,
	"pause_reason" text,
	"backoff_since" timestamp with time zone,
	"acknowledged_at" timestamp with time zone,
	"acknowledged_by" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "watch_control_line_allowed" CHECK ("line" in ('watch')),
	CONSTRAINT "watch_control_pause_complete" CHECK (("paused_until" is null) = ("paused_at" is null) and ("paused_until" is null or ("paused_by" is not null and "pause_reason" is not null))),
	CONSTRAINT "watch_control_pause_bounded" CHECK ("paused_until" is null or ("paused_until" > "paused_at" and "paused_until" <= "paused_at" + interval '2 hours')),
	CONSTRAINT "watch_control_ack_complete" CHECK (("acknowledged_at" is null) = ("acknowledged_by" is null))
);
--> statement-breakpoint
CREATE TABLE "ingest"."watch_tick" (
	"tick_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingest"."watch_tick_tick_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workflow_uid" uuid NOT NULL CONSTRAINT "watch_tick_workflow_uid_key" UNIQUE,
	"line" varchar(32) NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"outcome" varchar(16) NOT NULL,
	"discovery_run_id" uuid,
	"detail_run_id" uuid,
	"new_count" integer NOT NULL,
	"source_calls" integer NOT NULL,
	"failure_category" varchar(32),
	CONSTRAINT "watch_tick_line_allowed" CHECK ("line" in ('watch')),
	CONSTRAINT "watch_tick_outcome_allowed" CHECK ("outcome" in ('no-new', 'published', 'held', 'paused', 'failed')),
	CONSTRAINT "watch_tick_chronology" CHECK ("ended_at" >= "started_at"),
	CONSTRAINT "watch_tick_counts_nonnegative" CHECK ("new_count" >= 0 and "source_calls" >= 0),
	CONSTRAINT "watch_tick_idle_calls_nothing" CHECK ("outcome" not in ('held', 'paused') or ("discovery_run_id" is null and "detail_run_id" is null and "source_calls" = 0)),
	CONSTRAINT "watch_tick_published_has_detail_run" CHECK ("outcome" <> 'published' or "detail_run_id" is not null),
	CONSTRAINT "watch_tick_category_only_on_failure" CHECK ("outcome" = 'failed' or "failure_category" is null)
);
--> statement-breakpoint
CREATE INDEX "watch_tick_line_ended_idx" ON "ingest"."watch_tick" ("line","ended_at");--> statement-breakpoint
ALTER TABLE "ingest"."attempt_watch_call" ADD CONSTRAINT "attempt_watch_call_last_run_fkey" FOREIGN KEY ("last_run_id") REFERENCES "ingest"."run"("run_id");--> statement-breakpoint
ALTER TABLE "ingest"."attempt_watch_call" ADD CONSTRAINT "attempt_watch_call_last_observation_fkey" FOREIGN KEY ("last_observation_id") REFERENCES "ingest"."raw_observation"("observation_id");--> statement-breakpoint
ALTER TABLE "ingest"."watch_tick" ADD CONSTRAINT "watch_tick_discovery_run_fkey" FOREIGN KEY ("discovery_run_id") REFERENCES "ingest"."run"("run_id");--> statement-breakpoint
ALTER TABLE "ingest"."watch_tick" ADD CONSTRAINT "watch_tick_detail_run_fkey" FOREIGN KEY ("detail_run_id") REFERENCES "ingest"."run"("run_id");