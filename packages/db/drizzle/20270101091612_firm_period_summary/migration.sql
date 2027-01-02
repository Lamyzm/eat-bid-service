CREATE TABLE "app"."operator_firm_list_rule_change" (
	"operator_firm_list_rule_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_firm_list_rule_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"minimum_bid_count" integer NOT NULL,
	"minimum_average_award_count" numeric(6,1) NOT NULL,
	"award_share_below" numeric(7,6) NOT NULL,
	"active_within_days" integer NOT NULL,
	"high_bid_floor_multiplier" numeric(6,4) NOT NULL,
	"single_seat_share" numeric(7,6) NOT NULL,
	"excluded_area_code_value_ids" bigint[] NOT NULL,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_firm_list_rule_change_counts_positive" CHECK ("minimum_bid_count" >= 1 and "minimum_average_award_count" > 0 and "active_within_days" between 1 and 366),
	CONSTRAINT "operator_firm_list_rule_change_shares_between" CHECK ("award_share_below" > 0 and "award_share_below" <= 1
        and "single_seat_share" > 0 and "single_seat_share" <= 1),
	CONSTRAINT "operator_firm_list_rule_change_multiplier_above_floor" CHECK ("high_bid_floor_multiplier" > 1)
);
--> statement-breakpoint
CREATE TABLE "mart"."firm_period_summary" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"period_from_kst" date NOT NULL,
	"period_through_kst" date NOT NULL,
	"supplier_label" text,
	"bid_count" integer NOT NULL,
	"awarded_count" integer NOT NULL,
	"average_award_count" numeric(18,12) NOT NULL,
	"next_rank_count" integer NOT NULL,
	"below_floor_count" integer NOT NULL,
	"awarded_amount" numeric(18,2),
	"currency" char(3),
	"last_opened_at" timestamp with time zone NOT NULL,
	"high_bid_floor_multiplier" numeric(6,4),
	"high_bid_count" integer,
	"high_bid_awarded_count" integer,
	"high_bid_average_award_count" numeric(18,12),
	"seat_area_code_value_ids" bigint[] NOT NULL,
	"main_area_code_value_id" bigint,
	"main_area_bid_count" integer,
	"single_item_bid_count" integer NOT NULL,
	"several_item_bid_count" integer NOT NULL,
	"first_item_code_value_id" bigint,
	"first_item_bid_count" integer,
	"second_item_code_value_id" bigint,
	"second_item_bid_count" integer,
	CONSTRAINT "firm_period_summary_pkey" PRIMARY KEY("build_id","supplier_party_id"),
	CONSTRAINT "firm_period_summary_period_ordered" CHECK ("period_from_kst" <= "period_through_kst"),
	CONSTRAINT "firm_period_summary_counts_consistent" CHECK ("bid_count" >= 1
        and "awarded_count" >= 0 and "next_rank_count" >= 0 and "below_floor_count" >= 0
        and "awarded_count" + "next_rank_count" + "below_floor_count" <= "bid_count"
        and "average_award_count" > 0 and "average_award_count" <= "bid_count"
        and "single_item_bid_count" >= 0 and "several_item_bid_count" >= 0
        and "single_item_bid_count" + "several_item_bid_count" <= "bid_count"),
	CONSTRAINT "firm_period_summary_currency_with_amount" CHECK (("awarded_amount" is null) = ("currency" is null)),
	CONSTRAINT "firm_period_summary_high_bids_whole" CHECK (("high_bid_floor_multiplier" is null and "high_bid_count" is null
          and "high_bid_awarded_count" is null and "high_bid_average_award_count" is null)
        or ("high_bid_floor_multiplier" is not null and "high_bid_count" is not null
          and "high_bid_awarded_count" is not null and "high_bid_average_award_count" is not null
          and "high_bid_awarded_count" <= "high_bid_count" and "high_bid_count" <= "bid_count")),
	CONSTRAINT "firm_period_summary_main_area_whole" CHECK (("main_area_code_value_id" is null) = ("main_area_bid_count" is null)
        and ("main_area_code_value_id" is null) = (cardinality("seat_area_code_value_ids") = 0)),
	CONSTRAINT "firm_period_summary_items_whole" CHECK (("first_item_code_value_id" is null) = ("first_item_bid_count" is null)
        and ("second_item_code_value_id" is null) = ("second_item_bid_count" is null)
        and ("first_item_code_value_id" is null) = ("single_item_bid_count" = 0)
        and ("second_item_code_value_id" is null or "first_item_code_value_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."operator_firm_list_rule_change" ADD CONSTRAINT "operator_firm_list_rule_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "mart"."firm_period_summary" ADD CONSTRAINT "firm_period_summary_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
CREATE TRIGGER "firm_period_summary_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."firm_period_summary"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
