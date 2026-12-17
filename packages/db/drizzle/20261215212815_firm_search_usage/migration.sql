CREATE TABLE "app"."firm_search_usage" (
	"principal_id" bigint,
	"day_kst" date,
	"count" integer NOT NULL,
	CONSTRAINT "firm_search_usage_pkey" PRIMARY KEY("principal_id","day_kst"),
	CONSTRAINT "firm_search_usage_count_positive" CHECK ("count" >= 1)
);
--> statement-breakpoint
ALTER TABLE "app"."firm_search_usage" ADD CONSTRAINT "firm_search_usage_principal_id_principal_principal_id_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");