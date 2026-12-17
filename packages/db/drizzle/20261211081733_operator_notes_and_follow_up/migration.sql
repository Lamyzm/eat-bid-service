CREATE TABLE "app"."operator_follow_up_change" (
	"operator_follow_up_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_follow_up_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint,
	"supplier_party_id" bigint,
	"next_contact_on" date,
	"operator_note_id" bigint,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_follow_up_change_one_target" CHECK (("workspace_id" is null) <> ("supplier_party_id" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."operator_note" (
	"operator_note_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_note_operator_note_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint,
	"supplier_party_id" bigint,
	"channel" varchar(16) NOT NULL,
	"body" text NOT NULL,
	"written_by_principal_id" bigint NOT NULL,
	"written_at" timestamp with time zone NOT NULL,
	"request_id" uuid NOT NULL,
	"retracted_at" timestamp with time zone,
	"retracted_by_principal_id" bigint,
	CONSTRAINT "operator_note_one_target" CHECK (("workspace_id" is null) <> ("supplier_party_id" is null)),
	CONSTRAINT "operator_note_channel_known" CHECK ("channel" in ('phone', 'message', 'memo')),
	CONSTRAINT "operator_note_body_length" CHECK (char_length("body") between 1 and 1000),
	CONSTRAINT "operator_note_retraction_pair" CHECK (("retracted_at" is null) = ("retracted_by_principal_id" is null))
);
--> statement-breakpoint
CREATE INDEX "operator_follow_up_change_workspace_idx" ON "app"."operator_follow_up_change" ("workspace_id","operator_follow_up_change_id") WHERE "workspace_id" is not null;--> statement-breakpoint
CREATE INDEX "operator_follow_up_change_supplier_party_idx" ON "app"."operator_follow_up_change" ("supplier_party_id","operator_follow_up_change_id") WHERE "supplier_party_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "operator_note_request_key" ON "app"."operator_note" ("request_id");--> statement-breakpoint
CREATE INDEX "operator_note_workspace_idx" ON "app"."operator_note" ("workspace_id","operator_note_id") WHERE "workspace_id" is not null;--> statement-breakpoint
CREATE INDEX "operator_note_supplier_party_idx" ON "app"."operator_note" ("supplier_party_id","operator_note_id") WHERE "supplier_party_id" is not null;--> statement-breakpoint
ALTER TABLE "app"."operator_follow_up_change" ADD CONSTRAINT "operator_follow_up_change_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."operator_follow_up_change" ADD CONSTRAINT "operator_follow_up_change_note_fkey" FOREIGN KEY ("operator_note_id") REFERENCES "app"."operator_note"("operator_note_id");--> statement-breakpoint
ALTER TABLE "app"."operator_follow_up_change" ADD CONSTRAINT "operator_follow_up_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_note" ADD CONSTRAINT "operator_note_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."operator_note" ADD CONSTRAINT "operator_note_written_by_fkey" FOREIGN KEY ("written_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_note" ADD CONSTRAINT "operator_note_retracted_by_fkey" FOREIGN KEY ("retracted_by_principal_id") REFERENCES "app"."principal"("principal_id");