CREATE TABLE "mart"."build_item_words" (
	"build_id" bigint PRIMARY KEY,
	"words_version" varchar(32) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mart"."open_auction_snapshot_item_reading" (
	"open_auction_snapshot_id" bigint,
	"item_code_value_id" bigint,
	"source" varchar(16) NOT NULL,
	"certainty" varchar(8) NOT NULL,
	"word" text NOT NULL,
	CONSTRAINT "open_auction_snapshot_item_reading_pkey" PRIMARY KEY("open_auction_snapshot_id","item_code_value_id"),
	CONSTRAINT "open_auction_snapshot_item_reading_source_allowed" CHECK ("source" in ('item-field', 'title')),
	CONSTRAINT "open_auction_snapshot_item_reading_certainty_allowed" CHECK ("certainty" in ('named', 'possible'))
);
--> statement-breakpoint
CREATE TABLE "mart"."org_round_summary_item_reading" (
	"build_id" bigint,
	"auction_attempt_id" bigint,
	"item_code_value_id" bigint,
	"source" varchar(16) NOT NULL,
	"certainty" varchar(8) NOT NULL,
	"word" text NOT NULL,
	CONSTRAINT "org_round_summary_item_reading_pkey" PRIMARY KEY("build_id","auction_attempt_id","item_code_value_id"),
	CONSTRAINT "org_round_summary_item_reading_source_allowed" CHECK ("source" in ('item-field', 'title')),
	CONSTRAINT "org_round_summary_item_reading_certainty_allowed" CHECK ("certainty" in ('named', 'possible'))
);
--> statement-breakpoint
CREATE INDEX "open_auction_snapshot_item_reading_code_idx" ON "mart"."open_auction_snapshot_item_reading" ("item_code_value_id","open_auction_snapshot_id");--> statement-breakpoint
CREATE INDEX "org_round_summary_item_reading_build_code_idx" ON "mart"."org_round_summary_item_reading" ("build_id","item_code_value_id","auction_attempt_id");--> statement-breakpoint
ALTER TABLE "mart"."build_item_words" ADD CONSTRAINT "build_item_words_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
ALTER TABLE "mart"."open_auction_snapshot_item_reading" ADD CONSTRAINT "open_auction_snapshot_item_reading_XUC7Ud6uk6Q2_fkey" FOREIGN KEY ("open_auction_snapshot_id") REFERENCES "mart"."open_auction_snapshot"("open_auction_snapshot_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mart"."open_auction_snapshot_item_reading" ADD CONSTRAINT "open_auction_snapshot_item_reading_rRIQ1rXgAljK_fkey" FOREIGN KEY ("item_code_value_id") REFERENCES "core"."code_value"("code_value_id");--> statement-breakpoint
ALTER TABLE "mart"."org_round_summary_item_reading" ADD CONSTRAINT "org_round_summary_item_reading_E94DsKLZD8df_fkey" FOREIGN KEY ("item_code_value_id") REFERENCES "core"."code_value"("code_value_id");--> statement-breakpoint
ALTER TABLE "mart"."org_round_summary_item_reading" ADD CONSTRAINT "org_round_summary_item_reading_summary_fkey" FOREIGN KEY ("build_id","auction_attempt_id") REFERENCES "mart"."org_round_summary"("build_id","auction_attempt_id") ON DELETE CASCADE;--> statement-breakpoint
CREATE TRIGGER "build_item_words_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."build_item_words"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
