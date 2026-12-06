CREATE TABLE "app"."learned_pick_enablement" (
	"learned_pick_enablement_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."learned_pick_enablement_learned_pick_enablement_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"supplier_party_id" bigint NOT NULL,
	"enabled_at" timestamp with time zone NOT NULL,
	"enabled_by_principal_id" bigint NOT NULL,
	"disabled_at" timestamp with time zone,
	"disabled_by_principal_id" bigint,
	CONSTRAINT "learned_pick_enablement_disabled_complete" CHECK (("disabled_at" is null) = ("disabled_by_principal_id" is null)),
	CONSTRAINT "learned_pick_enablement_disabled_order" CHECK ("disabled_at" is null or "disabled_at" >= "enabled_at")
);
--> statement-breakpoint
CREATE TABLE "mart"."learned_pick_model" (
	"build_id" bigint PRIMARY KEY,
	"award_month_kst" date NOT NULL,
	"weights" bytea NOT NULL,
	"weights_format" varchar(16) NOT NULL,
	"model_sha256" char(64) NOT NULL,
	"trained_by" varchar(24) NOT NULL,
	"research_freeze_sha256" char(64),
	"research_code_hash" varchar(32),
	"train_from_month_kst" date NOT NULL,
	"train_to_month_kst" date NOT NULL,
	"validation_month_kst" date NOT NULL,
	"validation_b0_ratio" numeric(10,6) NOT NULL,
	"lambda_value" numeric(5,4) NOT NULL,
	"chosen_step" integer NOT NULL,
	"train_unit_count" integer NOT NULL,
	"past_round_count" integer NOT NULL,
	"memory_window_months" integer NOT NULL,
	"memory_minimum_rounds" integer NOT NULL,
	"torch_version" varchar(32),
	"torch_seed" integer NOT NULL,
	"numpy_seed" bigint NOT NULL,
	CONSTRAINT "learned_pick_model_trainer_allowed" CHECK ("trained_by" in ('operational', 'research-freeze')),
	CONSTRAINT "learned_pick_model_weights_format_allowed" CHECK ("weights_format" in ('npz-v1')),
	CONSTRAINT "learned_pick_model_weights_not_empty" CHECK (octet_length("weights") > 0),
	CONSTRAINT "learned_pick_model_sha256_hex" CHECK ("model_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "learned_pick_model_research_origin_complete" CHECK (("trained_by" = 'research-freeze')
        = ("research_freeze_sha256" is not null and "research_code_hash" is not null)),
	CONSTRAINT "learned_pick_model_research_sha256_hex" CHECK ("research_freeze_sha256" is null or "research_freeze_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "learned_pick_model_operational_knows_torch" CHECK ("trained_by" <> 'operational' or "torch_version" is not null),
	CONSTRAINT "learned_pick_model_months_are_first_day" CHECK (extract(day from "award_month_kst") = 1
        and extract(day from "train_from_month_kst") = 1
        and extract(day from "train_to_month_kst") = 1
        and extract(day from "validation_month_kst") = 1),
	CONSTRAINT "learned_pick_model_month_order" CHECK ("train_from_month_kst" <= "train_to_month_kst"
        and "train_to_month_kst" < "validation_month_kst"
        and "validation_month_kst" < "award_month_kst"),
	CONSTRAINT "learned_pick_model_counts_positive" CHECK ("train_unit_count" > 0 and "past_round_count" > 0
        and "memory_window_months" > 0 and "memory_minimum_rounds" > 0),
	CONSTRAINT "learned_pick_model_chosen_step_positive" CHECK ("chosen_step" > 0),
	CONSTRAINT "learned_pick_model_validation_ratio_positive" CHECK ("validation_b0_ratio" > 0),
	CONSTRAINT "learned_pick_model_lambda_nonnegative" CHECK ("lambda_value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "mart"."learned_pick_value" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"auction_attempt_id" bigint,
	"auction_revision_id" bigint NOT NULL,
	"multiple_ten_thousandths" integer NOT NULL,
	"expected_position_wins" numeric(12,6) NOT NULL,
	"memory_round_count" integer NOT NULL,
	"model_build_id" bigint NOT NULL,
	CONSTRAINT "learned_pick_value_pkey" PRIMARY KEY("build_id","supplier_party_id","auction_attempt_id"),
	CONSTRAINT "learned_pick_value_multiple_in_grid" CHECK ("multiple_ten_thousandths" between 9800 and 10040),
	CONSTRAINT "learned_pick_value_expected_wins_nonnegative" CHECK ("expected_position_wins" >= 0),
	CONSTRAINT "learned_pick_value_memory_at_least_minimum" CHECK ("memory_round_count" >= 70)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "learned_pick_enablement_active_key" ON "app"."learned_pick_enablement" ("workspace_id") WHERE "disabled_at" is null;--> statement-breakpoint
CREATE INDEX "learned_pick_enablement_workspace_enabled_idx" ON "app"."learned_pick_enablement" ("workspace_id","enabled_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "learned_pick_model_award_month_idx" ON "mart"."learned_pick_model" ("award_month_kst","build_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_enablement" ADD CONSTRAINT "learned_pick_enablement_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_enablement" ADD CONSTRAINT "learned_pick_enablement_enabled_by_principal_fkey" FOREIGN KEY ("enabled_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_enablement" ADD CONSTRAINT "learned_pick_enablement_disabled_by_principal_fkey" FOREIGN KEY ("disabled_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "mart"."learned_pick_model" ADD CONSTRAINT "learned_pick_model_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."learned_pick_value" ADD CONSTRAINT "learned_pick_value_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."learned_pick_value" ADD CONSTRAINT "learned_pick_value_model_build_id_build_build_id_fkey" FOREIGN KEY ("model_build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "app"."bid_display_record" DROP CONSTRAINT "bid_display_record_method_known", ADD CONSTRAINT "bid_display_record_method_known" CHECK ("method" in ('market-pick', 'national-rule', 'morning-habit', 'learned'));--> statement-breakpoint
ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value'));
--> statement-breakpoint
CREATE TRIGGER "learned_pick_model_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."learned_pick_model"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
--> statement-breakpoint
CREATE TRIGGER "learned_pick_value_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."learned_pick_value"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
