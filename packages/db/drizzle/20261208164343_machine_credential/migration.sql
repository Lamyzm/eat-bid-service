CREATE TABLE "app"."machine_credential" (
	"machine_credential_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."machine_credential_machine_credential_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"principal_id" bigint NOT NULL,
	"token_sha256" char(64) NOT NULL,
	"label" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "machine_credential_token_sha256_hex" CHECK ("token_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "machine_credential_label_present" CHECK (length(btrim("label")) > 0),
	CONSTRAINT "machine_credential_expiry_bounded" CHECK ("expires_at" > "issued_at" and "expires_at" <= "issued_at" + interval '400 days'),
	CONSTRAINT "machine_credential_revoked_after_issued" CHECK ("revoked_at" is null or "revoked_at" >= "issued_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "machine_credential_token_sha256_key" ON "app"."machine_credential" ("token_sha256");--> statement-breakpoint
CREATE INDEX "machine_credential_principal_idx" ON "app"."machine_credential" ("principal_id");--> statement-breakpoint
ALTER TABLE "app"."machine_credential" ADD CONSTRAINT "machine_credential_principal_id_principal_principal_id_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");