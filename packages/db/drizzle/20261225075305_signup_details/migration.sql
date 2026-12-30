CREATE TABLE "app"."terms_consent" (
	"principal_id" bigint,
	"terms_effective_date" date,
	"consented_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "terms_consent_pkey" PRIMARY KEY("principal_id","terms_effective_date")
);
--> statement-breakpoint
ALTER TABLE "app"."workspace_contact_phone" ADD COLUMN "contact_name" text;--> statement-breakpoint
ALTER TABLE "app"."terms_consent" ADD CONSTRAINT "terms_consent_principal_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."workspace_contact_phone" ADD CONSTRAINT "workspace_contact_phone_name_present" CHECK ("contact_name" is null or length(btrim("contact_name")) > 0);