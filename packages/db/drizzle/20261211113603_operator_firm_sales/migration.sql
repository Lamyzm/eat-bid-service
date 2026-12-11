CREATE TABLE "app"."operator_firm_phone" (
	"supplier_party_id" bigint PRIMARY KEY,
	"phone_number" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by_principal_id" bigint NOT NULL,
	CONSTRAINT "operator_firm_phone_present" CHECK (length(btrim("phone_number")) > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."sales_decline_change" (
	"sales_decline_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."sales_decline_change_sales_decline_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"supplier_party_id" bigint NOT NULL,
	"declined" boolean NOT NULL,
	"reason" text,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sales_decline_change_reason_when_declined" CHECK (("declined" and "reason" is not null and char_length(btrim("reason")) between 1 and 200) or (not "declined" and "reason" is null))
);
--> statement-breakpoint
CREATE INDEX "sales_decline_change_supplier_party_idx" ON "app"."sales_decline_change" ("supplier_party_id","sales_decline_change_id");--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD CONSTRAINT "operator_firm_phone_updated_by_principal_fkey" FOREIGN KEY ("updated_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."sales_decline_change" ADD CONSTRAINT "sales_decline_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");