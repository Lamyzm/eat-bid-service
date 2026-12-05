CREATE TABLE "app"."operator_recent_firm" (
	"principal_id" bigint,
	"supplier_party_id" bigint,
	"viewed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_recent_firm_pkey" PRIMARY KEY("principal_id","supplier_party_id")
);
--> statement-breakpoint
CREATE INDEX "operator_recent_firm_principal_viewed_idx" ON "app"."operator_recent_firm" ("principal_id","viewed_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "app"."operator_recent_firm" ADD CONSTRAINT "operator_recent_firm_principal_id_principal_principal_id_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");