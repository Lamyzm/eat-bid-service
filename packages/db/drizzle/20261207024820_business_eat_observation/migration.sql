CREATE TABLE "app"."business_eat_observation" (
	"business_eat_observation_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."business_eat_observation_business_eat_observation_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"registered_business_id" bigint NOT NULL,
	"auction_attempt_id" bigint NOT NULL,
	"bid_able" boolean NOT NULL,
	"bid_limit_reason" text,
	"submitted_amount" numeric(18,2),
	"first_observed_at" timestamp with time zone NOT NULL,
	"last_observed_at" timestamp with time zone NOT NULL,
	"observed_count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "business_eat_observation_content_key" UNIQUE NULLS NOT DISTINCT("registered_business_id","auction_attempt_id","bid_able","bid_limit_reason","submitted_amount"),
	CONSTRAINT "business_eat_observation_reason_only_when_unable" CHECK ("bid_able" = false or "bid_limit_reason" is null),
	CONSTRAINT "business_eat_observation_amount_nonnegative" CHECK ("submitted_amount" is null or "submitted_amount" >= 0),
	CONSTRAINT "business_eat_observation_observed_order" CHECK ("first_observed_at" <= "last_observed_at"),
	CONSTRAINT "business_eat_observation_count_positive" CHECK ("observed_count" >= 1)
);
--> statement-breakpoint
CREATE INDEX "business_eat_observation_attempt_idx" ON "app"."business_eat_observation" ("auction_attempt_id");--> statement-breakpoint
CREATE INDEX "business_eat_observation_workspace_observed_idx" ON "app"."business_eat_observation" ("workspace_id","last_observed_at");--> statement-breakpoint
ALTER TABLE "app"."business_eat_observation" ADD CONSTRAINT "business_eat_observation_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."business_eat_observation" ADD CONSTRAINT "business_eat_observation_registered_business_fkey" FOREIGN KEY ("registered_business_id") REFERENCES "app"."registered_business"("registered_business_id");