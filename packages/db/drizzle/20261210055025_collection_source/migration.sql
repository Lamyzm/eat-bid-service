CREATE TABLE "ingest"."collection_source" (
	"collection_source_id" smallint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ingest"."collection_source_collection_source_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 32767 START WITH 1 CACHE 1),
	"source" varchar(32) NOT NULL,
	"mode" varchar(32) NOT NULL,
	"expected_interval_minutes" integer NOT NULL,
	"min_items" integer DEFAULT 0 NOT NULL,
	"productive_stale_after_minutes" integer,
	"productive_stale_min_runs" smallint DEFAULT 0 NOT NULL,
	"judge_weekdays_only" boolean DEFAULT false NOT NULL,
	"judge_start_hour" smallint,
	"judge_end_hour" smallint,
	"rule_version" varchar(32) NOT NULL,
	"evidence" text NOT NULL,
	CONSTRAINT "ingest_collection_source_source_mode_key" UNIQUE("source","mode"),
	CONSTRAINT "ingest_collection_source_interval_positive" CHECK ("expected_interval_minutes" > 0),
	CONSTRAINT "ingest_collection_source_min_items_nonnegative" CHECK ("min_items" >= 0),
	CONSTRAINT "ingest_collection_source_stale_after_positive" CHECK ("productive_stale_after_minutes" is null or "productive_stale_after_minutes" > 0),
	CONSTRAINT "ingest_collection_source_stale_min_runs_nonnegative" CHECK ("productive_stale_min_runs" >= 0),
	CONSTRAINT "ingest_collection_source_judge_window" CHECK (("judge_start_hour" is null and "judge_end_hour" is null) or (
        "judge_start_hour" between 0 and 23
        and "judge_end_hour" between "judge_start_hour" and 23
      )),
	CONSTRAINT "ingest_collection_source_evidence_present" CHECK (length(btrim("evidence")) > 0)
);
--> statement-breakpoint
-- 이 줄부터는 손으로 더한 시드다(drizzle-kit이 만들지 않는다). 값의 진실 원천은 이 행들이고, 감시 평가기와 관제 화면이
-- 같은 행을 읽는다(#551). 값마다 규칙 버전과 근거 실측을 함께 둔다 — 근거는 2026-12-10 운영 ingest.run 읽기 전용 실측이다.
-- 주기는 infra/base/workflows의 CronWorkflow 예약과 같다(그쪽을 바꾸면 이 행도 바꾼다).
INSERT INTO "ingest"."collection_source"
  ("source", "mode", "expected_interval_minutes", "min_items", "productive_stale_after_minutes", "productive_stale_min_runs",
   "judge_weekdays_only", "judge_start_hour", "judge_end_hour", "rule_version", "evidence")
VALUES
  ('eat', 'poll-open', 10, 0, 45, 3, true, 9, 16, '2026-12-10.1',
   '바뀐 공고만 가져와 0건이 정상(14일 19/716, 거의 17~19시). 평일 9~16시 빈 회차 연속 최장 5회(60일, 11-02 하루)라 빈 회차 3번 넘게 45분이면 연다.'),
  ('eat', 'poll-results', 5, 0, NULL, 0, true, 9, 12, '2026-12-10.1',
   '바뀐 결과만 가져와 0건이 절반 넘게 정상(14일 223/419). 0건·신선도로 판정하지 않는다.'),
  ('eat', 'daily-reconcile', 1440, 1, 3000, 0, false, NULL, NULL, '2026-12-10.1',
   '90일 발행 0건 0번(최소 123건, 14일 0/14)이라 0건 발행은 사고. 생산적 발행 간격이 30시간을 넘은 적 4번(2일×3, 4일×1)이라 주기×2+2시간=50시간.'),
  ('eat', 'backfill', 60, 1, NULL, 0, false, NULL, NULL, '2026-12-10.1',
   '90일 발행 0건 0번(최소 1,721건). 창이 남았을 때만 돌아 신선도로 판정하지 않는다.'),
  ('eat', 'replay', 240, 1, NULL, 0, false, NULL, NULL, '2026-12-10.1',
   '90일 발행 0건 0번(최소 782건). 재처리할 창이 있을 때만 발행해 신선도로 판정하지 않는다.');
