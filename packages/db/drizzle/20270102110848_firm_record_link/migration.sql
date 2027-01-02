CREATE TABLE "app"."firm_record_link" (
	"firm_record_link_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."firm_record_link_firm_record_link_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"supplier_party_id" bigint NOT NULL,
	"token" text NOT NULL CONSTRAINT "firm_record_link_token_key" UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"created_by_principal_id" bigint NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by_principal_id" bigint,
	CONSTRAINT "firm_record_link_token_shape" CHECK ("token" ~ '^[a-km-np-z2-9]{26}$'),
	CONSTRAINT "firm_record_link_expires_after_created" CHECK ("expires_at" > "created_at"),
	CONSTRAINT "firm_record_link_revoked_by_someone" CHECK (("revoked_at" is null) = ("revoked_by_principal_id" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "firm_record_link_live_key" ON "app"."firm_record_link" ("supplier_party_id") WHERE "revoked_at" is null;--> statement-breakpoint
ALTER TABLE "app"."firm_record_link" ADD CONSTRAINT "firm_record_link_created_by_fkey" FOREIGN KEY ("created_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."firm_record_link" ADD CONSTRAINT "firm_record_link_revoked_by_fkey" FOREIGN KEY ("revoked_by_principal_id") REFERENCES "app"."principal"("principal_id");