CREATE TABLE "mart"."firm_directory" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"entry_build_id" bigint,
	"latest_label" text,
	"last_opened_at" timestamp with time zone,
	"previous_label" text,
	"previous_label_last_opened_at" timestamp with time zone,
	"main_area_code_value_id" bigint,
	"main_area_basis_count" integer,
	"frequent_organization_id" bigint,
	"recent_entry_count" integer,
	"recent_award_count" integer,
	CONSTRAINT "firm_directory_pkey" PRIMARY KEY("build_id","supplier_party_id"),
	CONSTRAINT "firm_directory_recent_counts_nonnegative" CHECK (("recent_entry_count" is null or "recent_entry_count" >= 0)
        and ("recent_award_count" is null or "recent_award_count" >= 0)
        and ("recent_award_count" is null or "recent_entry_count" is null
             or "recent_award_count" <= "recent_entry_count")),
	CONSTRAINT "firm_directory_previous_label_has_time" CHECK (("previous_label" is null) = ("previous_label_last_opened_at" is null))
);
--> statement-breakpoint
CREATE TABLE "mart"."firm_round_entry" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"auction_attempt_id" bigint,
	"auction_revision_id" bigint NOT NULL,
	"organization_id" bigint NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"award_method_code_value_id" bigint,
	"floor_rate" numeric(6,3),
	"base_relative_rate" numeric(9,4),
	"outcome" varchar(16) NOT NULL,
	"floor_line_base_relative" numeric(9,4),
	"winner_supplier_party_id" bigint,
	"awarded_base_relative_rate" numeric(9,4),
	"observed_roster_size" integer NOT NULL,
	"supplier_label" text,
	CONSTRAINT "firm_round_entry_pkey" PRIMARY KEY("build_id","supplier_party_id","auction_attempt_id"),
	CONSTRAINT "firm_round_entry_outcome_allowed" CHECK ("outcome" in ('awarded', 'above_floor', 'below_floor', 'failed', 'unknown')),
	CONSTRAINT "firm_round_entry_awarded_is_winner" CHECK ("outcome" <> 'awarded' or "winner_supplier_party_id" = "supplier_party_id"),
	CONSTRAINT "firm_round_entry_failed_has_no_winner" CHECK ("outcome" <> 'failed' or "winner_supplier_party_id" is null),
	CONSTRAINT "firm_round_entry_roster_size_positive" CHECK ("observed_roster_size" > 0)
);
--> statement-breakpoint
CREATE TABLE "mart"."firm_round_item" (
	"build_id" bigint,
	"auction_attempt_id" bigint,
	"item_code_value_id" bigint,
	CONSTRAINT "firm_round_item_pkey" PRIMARY KEY("build_id","auction_attempt_id","item_code_value_id")
);
--> statement-breakpoint
CREATE INDEX "firm_round_entry_build_org_opened_idx" ON "mart"."firm_round_entry" ("build_id","organization_id","opened_at");--> statement-breakpoint
ALTER TABLE "mart"."firm_directory" ADD CONSTRAINT "firm_directory_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."firm_directory" ADD CONSTRAINT "firm_directory_entry_build_fkey" FOREIGN KEY ("entry_build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."firm_round_entry" ADD CONSTRAINT "firm_round_entry_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."firm_round_item" ADD CONSTRAINT "firm_round_item_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."build" DROP CONSTRAINT "mart_build_name_allowed", ADD CONSTRAINT "mart_build_name_allowed" CHECK ("mart_name" in ('org_round_summary', 'win_rate_distribution_monthly', 'open_auction_snapshot',
        'learned_pick_model', 'learned_pick_value', 'value_model_score', 'firm_round_entry', 'firm_directory'));--> statement-breakpoint
CREATE TRIGGER "firm_round_entry_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."firm_round_entry"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
--> statement-breakpoint
CREATE TRIGGER "firm_round_item_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."firm_round_item"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
--> statement-breakpoint
CREATE TRIGGER "firm_directory_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."firm_directory"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
