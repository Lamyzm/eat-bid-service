CREATE TABLE "mart"."value_model_score_round" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"auction_attempt_id" bigint,
	"auction_revision_id" bigint NOT NULL,
	"award_month_kst" date NOT NULL,
	"model_id" varchar(8),
	"multiple_ten_thousandths" integer NOT NULL,
	"replay_awarded" boolean NOT NULL,
	"in_sample" boolean NOT NULL,
	"computed_in_build_id" bigint NOT NULL,
	"source_release_id" uuid NOT NULL,
	"publication_id" uuid,
	"calc_version" varchar(32) NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "value_model_score_round_pkey" PRIMARY KEY("build_id","supplier_party_id","auction_attempt_id","model_id"),
	CONSTRAINT "value_model_score_round_model_known" CHECK ("model_id" in ('b0', 'k2', 'v6')),
	CONSTRAINT "value_model_score_round_month_first_day" CHECK (extract(day from "award_month_kst") = 1),
	CONSTRAINT "value_model_score_round_multiple_positive" CHECK ("multiple_ten_thousandths" > 0)
);
--> statement-breakpoint
ALTER TABLE "mart"."value_model_score_round" ADD CONSTRAINT "value_model_score_round_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");