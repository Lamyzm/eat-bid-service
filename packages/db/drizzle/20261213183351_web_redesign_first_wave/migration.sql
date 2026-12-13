CREATE TABLE "mart"."eligibility_area_period_summary" (
	"build_id" bigint,
	"eligibility_area_code_value_id" bigint,
	"period" varchar(8),
	"period_from_kst" date NOT NULL,
	"period_through_kst" date NOT NULL,
	"round_count" integer NOT NULL,
	"organization_count" integer NOT NULL,
	"awarded_round_count" integer NOT NULL,
	"participant_count_median" numeric(9,1),
	"awarded_bid_rate_median" numeric(9,4),
	"above_floor_pp_median" numeric(9,4),
	"bid_count" integer NOT NULL,
	"below_floor_bid_count" integer NOT NULL,
	CONSTRAINT "eligibility_area_period_summary_pkey" PRIMARY KEY("build_id","eligibility_area_code_value_id","period"),
	CONSTRAINT "eligibility_area_period_summary_period_allowed" CHECK ("period" in ('12m', '6m')),
	CONSTRAINT "eligibility_area_period_summary_period_ordered" CHECK ("period_from_kst" <= "period_through_kst"),
	CONSTRAINT "eligibility_area_period_summary_counts_consistent" CHECK ("round_count" >= 0 and "organization_count" >= 0
        and "awarded_round_count" >= 0 and "awarded_round_count" <= "round_count"
        and "organization_count" <= "round_count"
        and "bid_count" >= 0 and "below_floor_bid_count" >= 0
        and "below_floor_bid_count" <= "bid_count"),
	CONSTRAINT "eligibility_area_period_summary_medians_need_awards" CHECK ("awarded_round_count" > 0
        or ("awarded_bid_rate_median" is null and "above_floor_pp_median" is null))
);
--> statement-breakpoint
CREATE TABLE "mart"."eligibility_round" (
	"build_id" bigint,
	"auction_attempt_id" bigint,
	"eligibility_area_code_value_id" bigint,
	"opened_at" timestamp with time zone NOT NULL,
	"organization_id" bigint NOT NULL,
	"award_method_code_value_id" bigint,
	"floor_rate" numeric(6,3),
	"item_class_code_value_id" bigint,
	"base_amount" numeric(18,2),
	"currency" char(3),
	"participant_count" integer,
	"bid_count" integer,
	"below_floor_bid_count" integer,
	"result" varchar(16) NOT NULL,
	"winner_supplier_party_id" bigint,
	"awarded_bid_rate" numeric(9,4),
	"above_floor_pp" numeric(9,4),
	"joint_area" boolean NOT NULL,
	"whole_sido" boolean NOT NULL,
	CONSTRAINT "eligibility_round_pkey" PRIMARY KEY("build_id","auction_attempt_id","eligibility_area_code_value_id"),
	CONSTRAINT "eligibility_round_result_allowed" CHECK ("result" in ('awarded', 'not-awarded', 'roster-pending', 'unknown')),
	CONSTRAINT "eligibility_round_currency_required_with_amount" CHECK ("base_amount" is null or "currency" is not null),
	CONSTRAINT "eligibility_round_counts_nonnegative" CHECK (("participant_count" is null or "participant_count" >= 0)
        and ("bid_count" is null or "bid_count" >= 0)
        and ("below_floor_bid_count" is null or "below_floor_bid_count" >= 0)),
	CONSTRAINT "eligibility_round_below_floor_within_bids" CHECK ("below_floor_bid_count" is null or "bid_count" is null
        or "below_floor_bid_count" <= "bid_count")
);
--> statement-breakpoint
ALTER TABLE "mart"."org_round_summary" ADD COLUMN "result_visible_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mart"."open_auction_snapshot" ADD COLUMN "first_visible_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "ingest_run_mode_status_ended_idx" ON "ingest"."run" ("mode","status","ended_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "org_round_summary_build_result_visible_idx" ON "mart"."org_round_summary" ("build_id","result_visible_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "open_auction_snapshot_build_first_visible_idx" ON "mart"."open_auction_snapshot" ("build_id","first_visible_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "eligibility_round_build_area_opened_idx" ON "mart"."eligibility_round" ("build_id","eligibility_area_code_value_id","opened_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "mart"."eligibility_area_period_summary" ADD CONSTRAINT "eligibility_area_period_summary_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."eligibility_round" ADD CONSTRAINT "eligibility_round_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value', 'value_model_score', 'eligibility_round'));--> statement-breakpoint
CREATE TRIGGER "eligibility_round_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."eligibility_round"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();--> statement-breakpoint
CREATE TRIGGER "eligibility_area_period_summary_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."eligibility_area_period_summary"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();