CREATE TABLE "app"."value_split_assignment" (
	"value_split_assignment_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."value_split_assignment_value_split_assignment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"registered_business_id" bigint NOT NULL,
	"auction_attempt_id" bigint NOT NULL,
	"base_amount" numeric(18,2) NOT NULL,
	"assignment_sequence" integer NOT NULL,
	"floor_rate" numeric(6,3) NOT NULL,
	"multiple_ten_thousandths" integer NOT NULL,
	"amount" numeric(18,2) NOT NULL,
	"reason" varchar(16) NOT NULL,
	"method" varchar(32) NOT NULL,
	"method_version" varchar(32) NOT NULL,
	"basis_period" varchar(32),
	"basis_observed_through" timestamp with time zone,
	"basis_count" integer,
	"basis_supplier_party_id" bigint,
	"expected_win_ratio" numeric(9,8),
	"first_multiple_ten_thousandths" integer,
	"first_expected_win_ratio" numeric(9,8),
	"expected_round_count" integer,
	"rule_version" varchar(32) NOT NULL,
	"assigned_at" timestamp with time zone NOT NULL,
	CONSTRAINT "value_split_assignment_business_key" UNIQUE("workspace_id","auction_attempt_id","base_amount","registered_business_id"),
	CONSTRAINT "value_split_assignment_amount_key" UNIQUE("workspace_id","auction_attempt_id","base_amount","amount"),
	CONSTRAINT "value_split_assignment_sequence_key" UNIQUE("workspace_id","auction_attempt_id","base_amount","assignment_sequence"),
	CONSTRAINT "value_split_assignment_reason_known" CHECK ("reason" in ('own', 'next', 'carried')),
	CONSTRAINT "value_split_assignment_method_known" CHECK ("method" in ('learned', 'segment-pick', 'market-pick', 'national-rule')),
	CONSTRAINT "value_split_assignment_sequence_positive" CHECK ("assignment_sequence" > 0),
	CONSTRAINT "value_split_assignment_expectation_whole" CHECK (("expected_win_ratio" is null) = ("expected_round_count" is null)
        and ("expected_win_ratio" is null or "expected_win_ratio" between 0 and 1)
        and ("first_expected_win_ratio" is null or ("first_expected_win_ratio" between 0 and 1
          and "first_multiple_ten_thousandths" is not null and "expected_round_count" is not null))),
	CONSTRAINT "value_split_assignment_multiple_positive" CHECK ("multiple_ten_thousandths" > 0)
);
--> statement-breakpoint
CREATE INDEX "value_split_assignment_auction_idx" ON "app"."value_split_assignment" ("auction_attempt_id");--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."value_split_assignment" ADD CONSTRAINT "value_split_assignment_business_fkey" FOREIGN KEY ("registered_business_id") REFERENCES "app"."registered_business"("registered_business_id");