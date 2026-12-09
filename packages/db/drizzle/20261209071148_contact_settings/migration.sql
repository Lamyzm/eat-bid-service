CREATE TABLE "app"."operator_contact_setting" (
	"singleton" boolean PRIMARY KEY DEFAULT true,
	"phone_number" text,
	"bank_name" text,
	"bank_account_number" text,
	"bank_account_holder" text,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by_principal_id" bigint NOT NULL,
	CONSTRAINT "operator_contact_setting_singleton" CHECK ("singleton"),
	CONSTRAINT "operator_contact_setting_bank_complete" CHECK (("bank_name" is null) = ("bank_account_number" is null)
        and ("bank_name" is null) = ("bank_account_holder" is null)),
	CONSTRAINT "operator_contact_setting_values_present" CHECK (("phone_number" is null or length(btrim("phone_number")) > 0)
        and ("bank_name" is null or length(btrim("bank_name")) > 0)
        and ("bank_account_number" is null or length(btrim("bank_account_number")) > 0)
        and ("bank_account_holder" is null or length(btrim("bank_account_holder")) > 0))
);
--> statement-breakpoint
CREATE TABLE "app"."workspace_contact_phone" (
	"workspace_id" bigint PRIMARY KEY,
	"phone_number" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by_principal_id" bigint NOT NULL,
	CONSTRAINT "workspace_contact_phone_present" CHECK (length(btrim("phone_number")) > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."operator_contact_setting" ADD CONSTRAINT "operator_contact_setting_updated_by_principal_fkey" FOREIGN KEY ("updated_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."workspace_contact_phone" ADD CONSTRAINT "workspace_contact_phone_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."workspace_contact_phone" ADD CONSTRAINT "workspace_contact_phone_updated_by_principal_fkey" FOREIGN KEY ("updated_by_principal_id") REFERENCES "app"."principal"("principal_id");