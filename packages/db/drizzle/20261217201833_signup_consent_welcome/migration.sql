CREATE TABLE "app"."marketing_consent_event" (
	"marketing_consent_event_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."marketing_consent_event_marketing_consent_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"principal_id" bigint NOT NULL,
	"granted" boolean NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."terms_consent" (
	"terms_consent_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."terms_consent_terms_consent_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"principal_id" bigint NOT NULL,
	"terms_effective_date" date NOT NULL,
	"consented_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "terms_consent_principal_effective_date_key" UNIQUE("principal_id","terms_effective_date")
);
--> statement-breakpoint
ALTER TABLE "app"."principal" ADD COLUMN "welcomed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "marketing_consent_event_principal_idx" ON "app"."marketing_consent_event" ("principal_id","marketing_consent_event_id");--> statement-breakpoint
ALTER TABLE "app"."marketing_consent_event" ADD CONSTRAINT "marketing_consent_event_principal_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."terms_consent" ADD CONSTRAINT "terms_consent_principal_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");