CREATE TABLE "mart"."firm_round_entry" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"opened_at" timestamp with time zone,
	"auction_attempt_id" bigint,
	"organization_id" bigint NOT NULL,
	"award_method_code_value_id" bigint,
	"floor_rate" numeric(6,3),
	"item_class_code_value_id" bigint,
	"roster_size" integer NOT NULL,
	"submission_count" integer NOT NULL,
	"bid_base_rate" numeric(9,4),
	"day_floor_bid_rate" numeric(9,4),
	"awarded_bid_rate" numeric(9,4),
	"result" varchar(16) NOT NULL,
	"winner_supplier_party_id" bigint,
	"supplier_label" text,
	CONSTRAINT "firm_round_entry_pkey" PRIMARY KEY("build_id","supplier_party_id","opened_at","auction_attempt_id"),
	CONSTRAINT "firm_round_entry_result_allowed" CHECK ("result" in ('awarded', 'above-floor', 'below-floor', 'not-awarded', 'unknown')),
	CONSTRAINT "firm_round_entry_counts_positive" CHECK ("roster_size" >= 1 and "submission_count" >= 1),
	CONSTRAINT "firm_round_entry_result_matches_winner" CHECK (("result" = 'awarded') = ("winner_supplier_party_id" is not distinct from "supplier_party_id")
        and ("result" = 'not-awarded') = ("winner_supplier_party_id" is null))
);
--> statement-breakpoint
CREATE INDEX "firm_round_entry_build_organization_opened_idx" ON "mart"."firm_round_entry" ("build_id","organization_id","opened_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "mart"."firm_round_entry" ADD CONSTRAINT "firm_round_entry_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value', 'value_model_score', 'eligibility_round',
        'firm_round_entry'));--> statement-breakpoint
CREATE TRIGGER "firm_round_entry_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."firm_round_entry"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();