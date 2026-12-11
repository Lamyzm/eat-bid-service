CREATE TABLE "app"."registered_business_area_change" (
	"registered_business_area_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."registered_business_area_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"registered_business_id" bigint NOT NULL,
	"added_code_value_ids" bigint[] DEFAULT '{}'::bigint[] NOT NULL,
	"removed_code_value_ids" bigint[] DEFAULT '{}'::bigint[] NOT NULL,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "registered_business_area_change_not_empty" CHECK (cardinality("added_code_value_ids") + cardinality("removed_code_value_ids") > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."registered_business" ADD COLUMN "revoked_by_principal_id" bigint;--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD COLUMN "new_customer_dismissed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD COLUMN "new_customer_dismissed_by_principal_id" bigint;--> statement-breakpoint
CREATE INDEX "registered_business_area_change_business_idx" ON "app"."registered_business_area_change" ("registered_business_id","registered_business_area_change_id");--> statement-breakpoint
ALTER TABLE "app"."registered_business" ADD CONSTRAINT "registered_business_revoked_by_fkey" FOREIGN KEY ("revoked_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."registered_business_area_change" ADD CONSTRAINT "registered_business_area_change_business_fkey" FOREIGN KEY ("registered_business_id") REFERENCES "app"."registered_business"("registered_business_id");--> statement-breakpoint
ALTER TABLE "app"."registered_business_area_change" ADD CONSTRAINT "registered_business_area_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD CONSTRAINT "workspace_new_customer_dismissed_by_fkey" FOREIGN KEY ("new_customer_dismissed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."registered_business" ADD CONSTRAINT "registered_business_revoked_by_only_when_revoked" CHECK ("revoked_by_principal_id" is null or "revoked_at" is not null);--> statement-breakpoint
ALTER TABLE "app"."workspace" ADD CONSTRAINT "workspace_new_customer_dismissal_pair" CHECK (("new_customer_dismissed_at" is null) = ("new_customer_dismissed_by_principal_id" is null));