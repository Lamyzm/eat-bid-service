CREATE TABLE "core"."reserve_price_draw" (
	"auction_revision_id" bigint PRIMARY KEY,
	"auction_attempt_id" bigint NOT NULL,
	"candidate_sequences" text[] NOT NULL,
	"candidate_ratios" numeric(7,6)[] NOT NULL,
	"candidate_amounts" numeric(18,2)[] NOT NULL,
	"currency" char(3) NOT NULL,
	"selection_code_value_ids" bigint[] NOT NULL,
	"observation_id" bigint NOT NULL,
	CONSTRAINT "reserve_price_draw_candidates_aligned" CHECK (cardinality("candidate_sequences") >= 1
        and cardinality("candidate_ratios") = cardinality("candidate_sequences")
        and cardinality("candidate_amounts") = cardinality("candidate_sequences")
        and cardinality("selection_code_value_ids") = cardinality("candidate_sequences")),
	CONSTRAINT "reserve_price_draw_candidates_present" CHECK (array_position("candidate_sequences", null) is null
        and array_position("candidate_ratios", null) is null
        and array_position("candidate_amounts", null) is null
        and array_position("selection_code_value_ids", null) is null)
);
--> statement-breakpoint
ALTER TABLE "core"."reserve_price_draw" ADD CONSTRAINT "reserve_price_draw_xRz5NNIpuAOP_fkey" FOREIGN KEY ("observation_id") REFERENCES "ingest"."raw_observation"("observation_id");--> statement-breakpoint
ALTER TABLE "core"."reserve_price_draw" ADD CONSTRAINT "reserve_price_draw_auction_revision_fkey" FOREIGN KEY ("auction_revision_id","auction_attempt_id") REFERENCES "core"."auction_revision"("auction_revision_id","auction_attempt_id");