CREATE TABLE "mart"."firm_value_comparison" (
	"comparison_build_id" bigint,
	"supplier_party_id" bigint,
	"opened_month_kst" date,
	"compared_bid_count" integer NOT NULL,
	"actual_award_count" integer NOT NULL,
	"replay_award_count" integer NOT NULL,
	"expected_award_count" numeric(18,12) NOT NULL,
	CONSTRAINT "firm_value_comparison_pkey" PRIMARY KEY("comparison_build_id","supplier_party_id","opened_month_kst"),
	CONSTRAINT "firm_value_comparison_month_first_day" CHECK (extract(day from "opened_month_kst") = 1),
	CONSTRAINT "firm_value_comparison_counts_within_compared" CHECK ("compared_bid_count" > 0
        and "actual_award_count" between 0 and "compared_bid_count"
        and "replay_award_count" between 0 and "compared_bid_count"
        and "expected_award_count" between 0 and "compared_bid_count")
);
--> statement-breakpoint
CREATE TABLE "mart"."firm_value_comparison_build" (
	"comparison_build_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "mart"."firm_value_comparison_build_comparison_build_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"from_month_kst" date NOT NULL,
	"through_month_kst" date NOT NULL,
	"model_version" text NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"row_count" integer NOT NULL,
	CONSTRAINT "firm_value_comparison_build_months" CHECK (extract(day from "from_month_kst") = 1 and extract(day from "through_month_kst") = 1
        and "from_month_kst" <= "through_month_kst"),
	CONSTRAINT "firm_value_comparison_build_model_present" CHECK (length(btrim("model_version")) > 0),
	CONSTRAINT "firm_value_comparison_build_row_count" CHECK ("row_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "mart"."firm_value_comparison" ADD CONSTRAINT "firm_value_comparison_build_fkey" FOREIGN KEY ("comparison_build_id") REFERENCES "mart"."firm_value_comparison_build"("comparison_build_id") ON DELETE CASCADE;