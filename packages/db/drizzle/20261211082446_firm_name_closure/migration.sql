CREATE TABLE "app"."firm_name_closure" (
	"firm_name_closure_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."firm_name_closure_firm_name_closure_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"supplier_party_id" bigint NOT NULL,
	"kind" varchar(16) NOT NULL,
	"verification" varchar(32),
	"reason" text NOT NULL,
	"actor_principal_id" bigint NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "firm_name_closure_kind_known" CHECK ("kind" in ('closed', 'reopened')),
	CONSTRAINT "firm_name_closure_verification_matches_kind" CHECK (case
        when "kind" = 'closed' then "verification" in ('business_registration_number')
        else "verification" is null
      end),
	CONSTRAINT "firm_name_closure_reason_present" CHECK (length(btrim("reason")) between 1 and 500)
);
--> statement-breakpoint
CREATE INDEX "firm_name_closure_party_occurred_idx" ON "app"."firm_name_closure" ("supplier_party_id","occurred_at" DESC NULLS LAST,"firm_name_closure_id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "app"."firm_name_closure" ADD CONSTRAINT "firm_name_closure_actor_fkey" FOREIGN KEY ("actor_principal_id") REFERENCES "app"."principal"("principal_id");