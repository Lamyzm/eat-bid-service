CREATE TABLE "app"."value_check_target" (
	"value_check_target_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."value_check_target_value_check_target_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"business_number" char(10) NOT NULL,
	"supplier_party_id" bigint NOT NULL,
	"reason" text NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	"added_by_principal_id" bigint NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by_principal_id" bigint,
	CONSTRAINT "value_check_target_business_number_digits" CHECK ("business_number" ~ '^[0-9]{10}$'),
	CONSTRAINT "value_check_target_reason_present" CHECK (length(btrim("reason")) between 1 and 200),
	CONSTRAINT "value_check_target_removed_complete" CHECK (("removed_at" is null) = ("removed_by_principal_id" is null)),
	CONSTRAINT "value_check_target_removed_order" CHECK ("removed_at" is null or "removed_at" >= "added_at")
);
--> statement-breakpoint
CREATE TABLE "mart"."value_model_score" (
	"build_id" bigint,
	"value_check_target_id" bigint,
	"supplier_party_id" bigint NOT NULL,
	"award_month_kst" date,
	"model_id" varchar(8),
	"model_version" varchar(48),
	"source" varchar(16),
	"outcome" varchar(24) NOT NULL,
	"auction_count" integer NOT NULL,
	"expected_wins" numeric(12,6),
	"replay_wins" integer,
	"expected_amount" numeric(20,2),
	"replay_amount" numeric(20,2),
	"actual_expected_wins" numeric(12,6) NOT NULL,
	"actual_replay_wins" integer NOT NULL,
	"actual_expected_amount" numeric(20,2) NOT NULL,
	"actual_replay_amount" numeric(20,2) NOT NULL,
	"wins_difference_low" numeric(12,6),
	"wins_difference_high" numeric(12,6),
	"amount_difference_low" numeric(20,2),
	"amount_difference_high" numeric(20,2),
	"computed_in_build_id" bigint NOT NULL,
	"source_release_id" uuid NOT NULL,
	"publication_id" uuid,
	"calc_version" varchar(32) NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "value_model_score_pkey" PRIMARY KEY("build_id","value_check_target_id","award_month_kst","model_id","source"),
	CONSTRAINT "value_model_score_model_known" CHECK ("model_id" in ('b0', 'k2')),
	CONSTRAINT "value_model_score_source_known" CHECK ("source" in ('replay')),
	CONSTRAINT "value_model_score_outcome_known" CHECK ("outcome" in ('computed', 'below-memory-minimum', 'no-model')),
	CONSTRAINT "value_model_score_month_first_day" CHECK (extract(day from "award_month_kst") = 1),
	CONSTRAINT "value_model_score_auction_count_nonnegative" CHECK ("auction_count" >= 0),
	CONSTRAINT "value_model_score_model_numbers_follow_outcome" CHECK (("outcome" = 'computed') = (
        "model_version" is not null and "expected_wins" is not null and "replay_wins" is not null
        and "expected_amount" is not null and "replay_amount" is not null
        and "wins_difference_low" is not null and "wins_difference_high" is not null
        and "amount_difference_low" is not null and "amount_difference_high" is not null)),
	CONSTRAINT "value_model_score_intervals_ordered" CHECK (("wins_difference_low" is null or "wins_difference_low" <= "wins_difference_high")
        and ("amount_difference_low" is null or "amount_difference_low" <= "amount_difference_high")),
	CONSTRAINT "value_model_score_wins_within_auctions" CHECK ("actual_replay_wins" between 0 and "auction_count"
        and ("replay_wins" is null or "replay_wins" between 0 and "auction_count"))
);
--> statement-breakpoint
CREATE TABLE "mart"."value_model_score_target" (
	"build_id" bigint,
	"value_check_target_id" bigint,
	"supplier_party_id" bigint NOT NULL,
	"computed_in_build_id" bigint NOT NULL,
	"from_month_kst" date NOT NULL,
	"to_month_kst" date NOT NULL,
	"read_seconds" numeric(10,3) NOT NULL,
	"compute_seconds" numeric(10,3) NOT NULL,
	"source_release_id" uuid NOT NULL,
	"publication_id" uuid,
	"calc_version" varchar(32) NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "value_model_score_target_pkey" PRIMARY KEY("build_id","value_check_target_id"),
	CONSTRAINT "value_model_score_target_months_first_day" CHECK (extract(day from "from_month_kst") = 1 and extract(day from "to_month_kst") = 1
        and "from_month_kst" <= "to_month_kst"),
	CONSTRAINT "value_model_score_target_seconds_nonnegative" CHECK ("read_seconds" >= 0 and "compute_seconds" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "value_check_target_active_party_key" ON "app"."value_check_target" ("supplier_party_id") WHERE "removed_at" is null;--> statement-breakpoint
CREATE INDEX "value_check_target_added_idx" ON "app"."value_check_target" ("added_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "value_model_score_target_target_build_idx" ON "mart"."value_model_score_target" ("value_check_target_id","build_id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "app"."value_check_target" ADD CONSTRAINT "value_check_target_added_by_principal_fkey" FOREIGN KEY ("added_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."value_check_target" ADD CONSTRAINT "value_check_target_removed_by_principal_fkey" FOREIGN KEY ("removed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "mart"."value_model_score" ADD CONSTRAINT "value_model_score_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."value_model_score_target" ADD CONSTRAINT "value_model_score_target_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value', 'value_model_score'));--> statement-breakpoint
CREATE TRIGGER "value_model_score_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."value_model_score"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();--> statement-breakpoint
CREATE TRIGGER "value_model_score_target_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."value_model_score_target"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();