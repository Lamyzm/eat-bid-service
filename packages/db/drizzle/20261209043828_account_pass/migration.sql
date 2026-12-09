CREATE TABLE "app"."account_pass" (
	"account_pass_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."account_pass_account_pass_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"reason" varchar(16) NOT NULL,
	"payer_name" text,
	"memo" text,
	"request_id" uuid,
	"created_by_principal_id" bigint,
	"created_at" timestamp with time zone NOT NULL,
	"canceled_at" timestamp with time zone,
	"canceled_by_principal_id" bigint,
	CONSTRAINT "account_pass_reason_known" CHECK ("reason" in ('payment', 'pilot', 'free', 'correction')),
	CONSTRAINT "account_pass_period_order" CHECK ("starts_at" <= "ends_at"),
	CONSTRAINT "account_pass_canceled_complete" CHECK (("canceled_at" is null) = ("canceled_by_principal_id" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."account_pass_event" (
	"account_pass_event_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."account_pass_event_account_pass_event_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"account_pass_id" bigint NOT NULL,
	"workspace_id" bigint NOT NULL,
	"kind" varchar(16) NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"actor_principal_id" bigint,
	"reason" varchar(16),
	"payer_name" text,
	"memo" text,
	"previous_ends_at" timestamp with time zone,
	"next_ends_at" timestamp with time zone,
	"request_id" uuid,
	CONSTRAINT "account_pass_event_kind_known" CHECK ("kind" in ('migrated', 'granted', 'extended', 'canceled', 'terminated')),
	CONSTRAINT "account_pass_event_actor_present" CHECK (("actor_principal_id" is null) = ("kind" = 'migrated')),
	CONSTRAINT "account_pass_event_reason_matches_kind" CHECK (case
        when "kind" in ('migrated', 'granted', 'extended') then "reason" in ('payment', 'pilot', 'free', 'correction')
        when "kind" = 'terminated' then "reason" in ('refund', 'correction', 'other')
        else "reason" is null
      end)
);
--> statement-breakpoint
CREATE INDEX "account_pass_workspace_ends_idx" ON "app"."account_pass" ("workspace_id","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "account_pass_request_key" ON "app"."account_pass" ("workspace_id","request_id") WHERE "request_id" is not null;--> statement-breakpoint
CREATE INDEX "account_pass_event_workspace_idx" ON "app"."account_pass_event" ("workspace_id","occurred_at");--> statement-breakpoint
ALTER TABLE "app"."account_pass" ADD CONSTRAINT "account_pass_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."account_pass" ADD CONSTRAINT "account_pass_created_by_principal_fkey" FOREIGN KEY ("created_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."account_pass" ADD CONSTRAINT "account_pass_canceled_by_principal_fkey" FOREIGN KEY ("canceled_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."account_pass_event" ADD CONSTRAINT "account_pass_event_account_pass_fkey" FOREIGN KEY ("account_pass_id") REFERENCES "app"."account_pass"("account_pass_id");--> statement-breakpoint
ALTER TABLE "app"."account_pass_event" ADD CONSTRAINT "account_pass_event_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."account_pass_event" ADD CONSTRAINT "account_pass_event_actor_fkey" FOREIGN KEY ("actor_principal_id") REFERENCES "app"."principal"("principal_id");