ALTER TABLE "mart"."value_model_score" DROP CONSTRAINT "value_model_score_model_known", ADD CONSTRAINT "value_model_score_model_known" CHECK ("model_id" in ('b0', 'k2', 'v6'));--> statement-breakpoint
DROP INDEX "mart"."value_model_score_target_target_build_idx";--> statement-breakpoint
ALTER TABLE "mart"."value_model_score" DROP COLUMN "value_check_target_id";--> statement-breakpoint
ALTER TABLE "mart"."value_model_score_target" DROP COLUMN "value_check_target_id";--> statement-breakpoint
ALTER TABLE "mart"."value_model_score" ADD CONSTRAINT "value_model_score_pkey" PRIMARY KEY("build_id","supplier_party_id","award_month_kst","model_id","source");--> statement-breakpoint
ALTER TABLE "mart"."value_model_score_target" ADD CONSTRAINT "value_model_score_target_pkey" PRIMARY KEY("build_id","supplier_party_id");--> statement-breakpoint
CREATE INDEX "value_model_score_target_party_build_idx" ON "mart"."value_model_score_target" ("supplier_party_id","build_id" DESC NULLS LAST);
