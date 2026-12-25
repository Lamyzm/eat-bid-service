CREATE TABLE "app"."account_business_slot_change" (
	"account_business_slot_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."account_business_slot_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"slots" integer NOT NULL,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "account_business_slot_change_slots_range" CHECK ("slots" between 1 and 50)
);
--> statement-breakpoint
CREATE TABLE "app"."eligibility_area_capacity_change" (
	"eligibility_area_capacity_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."eligibility_area_capacity_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"eligibility_area_code_value_id" bigint NOT NULL,
	"capacity" integer NOT NULL,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "eligibility_area_capacity_change_capacity_range" CHECK ("capacity" between 1 and 50)
);
--> statement-breakpoint
ALTER TABLE "monitoring"."notification" DROP CONSTRAINT "monitoring_notification_operator_event_only_on_new_customer";--> statement-breakpoint
ALTER TABLE "app"."operator_event" ADD COLUMN "active_business_count" integer;--> statement-breakpoint
ALTER TABLE "app"."operator_event" ADD COLUMN "business_slots" integer;--> statement-breakpoint
CREATE INDEX "account_business_slot_change_workspace_idx" ON "app"."account_business_slot_change" ("workspace_id","account_business_slot_change_id");--> statement-breakpoint
CREATE INDEX "eligibility_area_capacity_change_area_idx" ON "app"."eligibility_area_capacity_change" ("eligibility_area_code_value_id","eligibility_area_capacity_change_id");--> statement-breakpoint
ALTER TABLE "app"."account_business_slot_change" ADD CONSTRAINT "account_business_slot_change_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."account_business_slot_change" ADD CONSTRAINT "account_business_slot_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."eligibility_area_capacity_change" ADD CONSTRAINT "eligibility_area_capacity_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_event" ADD CONSTRAINT "operator_event_slot_counts_only_on_exceeded" CHECK (case when "kind" = 'business_slots_exceeded'
        then "active_business_count" is not null and "business_slots" is not null and "active_business_count" > "business_slots"
        else "active_business_count" is null and "business_slots" is null end);--> statement-breakpoint
ALTER TABLE "app"."operator_event" ADD CONSTRAINT "operator_event_slots_exceeded_has_no_business" CHECK ("kind" <> 'business_slots_exceeded' or ("business_number_prefix" is null and "eat_firm_name" is null
        and cardinality("same_number_workspace_ids") = 0));--> statement-breakpoint
ALTER TABLE "monitoring"."notification" ADD CONSTRAINT "monitoring_notification_operator_event_matches_kind" CHECK (("kind" in ('new_customer', 'slots_exceeded')) = ("operator_event_id" is not null));--> statement-breakpoint
ALTER TABLE "app"."operator_event" DROP CONSTRAINT "operator_event_kind_known", ADD CONSTRAINT "operator_event_kind_known" CHECK ("kind" in ('customer_registered', 'account_pass_changed', 'customer_dismissed', 'business_slots_exceeded'));--> statement-breakpoint
ALTER TABLE "monitoring"."notification" DROP CONSTRAINT "monitoring_notification_kind", ADD CONSTRAINT "monitoring_notification_kind" CHECK ("kind" in ('opened', 'repeat', 'resolved', 'digest', 'new_customer', 'slots_exceeded', 'operator_morning'));