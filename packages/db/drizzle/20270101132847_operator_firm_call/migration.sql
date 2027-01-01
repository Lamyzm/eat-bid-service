CREATE TABLE "app"."operator_call" (
	"operator_call_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_call_operator_call_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"supplier_party_id" bigint NOT NULL,
	"principal_id" bigint NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"result" varchar(24),
	"difficulties" varchar(24)[] DEFAULT '{}'::varchar(24)[] NOT NULL,
	"operator_note_id" bigint,
	CONSTRAINT "operator_call_ended_after_started" CHECK ("ended_at" is null or "ended_at" >= "started_at"),
	CONSTRAINT "operator_call_result_known" CHECK ("result" in ('record-sent', 'later', 'not-interested', 'no-answer', 'wrong-number', 'refused')),
	CONSTRAINT "operator_call_result_when_ended" CHECK ("result" is null or "ended_at" is not null),
	CONSTRAINT "operator_call_details_with_result" CHECK ("result" is not null or ("operator_note_id" is null and cardinality("difficulties") = 0)),
	CONSTRAINT "operator_call_difficulties_known" CHECK ("difficulties" <@ array['choosing-value', 'time', 'few-awards', 'below-floor', 'checking-results']::varchar[])
);
--> statement-breakpoint
CREATE TABLE "app"."operator_call_list_entry" (
	"supplier_party_id" bigint PRIMARY KEY,
	"position" integer NOT NULL,
	"added_by_principal_id" bigint NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_call_list_entry_position_positive" CHECK ("position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "app"."operator_call_script_change" (
	"operator_call_script_change_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."operator_call_script_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"script" jsonb NOT NULL,
	"changed_by_principal_id" bigint NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_call_script_change_is_object" CHECK (jsonb_typeof("script") = 'object')
);
--> statement-breakpoint
CREATE TABLE "app"."operator_firm_hold" (
	"supplier_party_id" bigint PRIMARY KEY,
	"principal_id" bigint NOT NULL,
	"held_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD COLUMN "source" varchar(24);--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD COLUMN "source_text" text;--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD COLUMN "confirmed_on" date;--> statement-breakpoint
CREATE UNIQUE INDEX "operator_call_open_firm_key" ON "app"."operator_call" ("supplier_party_id") WHERE "ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "operator_call_open_principal_key" ON "app"."operator_call" ("principal_id") WHERE "ended_at" is null;--> statement-breakpoint
CREATE INDEX "operator_call_supplier_party_idx" ON "app"."operator_call" ("supplier_party_id","operator_call_id");--> statement-breakpoint
ALTER TABLE "app"."operator_call" ADD CONSTRAINT "operator_call_principal_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_call" ADD CONSTRAINT "operator_call_note_fkey" FOREIGN KEY ("operator_note_id") REFERENCES "app"."operator_note"("operator_note_id");--> statement-breakpoint
ALTER TABLE "app"."operator_call_list_entry" ADD CONSTRAINT "operator_call_list_entry_added_by_fkey" FOREIGN KEY ("added_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_call_script_change" ADD CONSTRAINT "operator_call_script_change_changed_by_fkey" FOREIGN KEY ("changed_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_firm_hold" ADD CONSTRAINT "operator_firm_hold_principal_fkey" FOREIGN KEY ("principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD CONSTRAINT "operator_firm_phone_source_known" CHECK ("source" in ('procurement-registry', 'naver-map', 'kakao-map', 'website', 'web-search', 'other'));--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone" ADD CONSTRAINT "operator_firm_phone_source_text_when_other" CHECK (case when "source" = 'other' then "source_text" is not null and char_length(btrim("source_text")) between 1 and 40
        else "source_text" is null end);