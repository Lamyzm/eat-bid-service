CREATE TABLE "app"."operator_event" (
	"operator_event_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_event_operator_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"kind" varchar(32) NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"business_number_prefix" char(3),
	"eat_firm_name" text,
	"same_number_workspace_ids" bigint[] DEFAULT '{}'::bigint[] NOT NULL,
	"account_pass_ends_at" timestamp with time zone,
	CONSTRAINT "operator_event_kind_known" CHECK ("kind" in ('customer_registered', 'account_pass_changed', 'customer_dismissed')),
	CONSTRAINT "operator_event_business_number_prefix_digits" CHECK ("business_number_prefix" is null or "business_number_prefix" ~ '^[0-9]{3}$'),
	CONSTRAINT "operator_event_customer_registered_has_prefix" CHECK ("kind" <> 'customer_registered' or "business_number_prefix" is not null),
	CONSTRAINT "operator_event_pass_end_only_on_pass" CHECK ("kind" = 'account_pass_changed' or "account_pass_ends_at" is null)
);
--> statement-breakpoint
ALTER TABLE "monitoring"."notification" ADD COLUMN "operator_event_id" bigint;--> statement-breakpoint
CREATE INDEX "operator_event_kind_occurred_idx" ON "app"."operator_event" ("kind","occurred_at");--> statement-breakpoint
CREATE INDEX "operator_event_workspace_occurred_idx" ON "app"."operator_event" ("workspace_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "operator_event_customer_registered_key" ON "app"."operator_event" ("workspace_id") WHERE "kind" = 'customer_registered';--> statement-breakpoint
CREATE INDEX "monitoring_notification_operator_event_idx" ON "monitoring"."notification" ("environment","operator_event_id") WHERE "operator_event_id" is not null;--> statement-breakpoint
ALTER TABLE "app"."operator_event" ADD CONSTRAINT "operator_event_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "monitoring"."notification" ADD CONSTRAINT "monitoring_notification_operator_event_only_on_new_customer" CHECK (("kind" = 'new_customer') = ("operator_event_id" is not null));--> statement-breakpoint
ALTER TABLE "monitoring"."notification" DROP CONSTRAINT "monitoring_notification_kind", ADD CONSTRAINT "monitoring_notification_kind" CHECK ("kind" in ('opened', 'repeat', 'resolved', 'digest', 'new_customer', 'operator_morning'));