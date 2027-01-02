CREATE TABLE "app"."operator_firm_phone_source" (
	"supplier_party_id" bigint,
	"source" varchar(24),
	"source_text" text,
	"phone_number" text,
	"cleared_reason" varchar(16),
	"confirmed_on" date,
	"chosen_at" timestamp with time zone,
	"saved_by_principal_id" bigint,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "operator_firm_phone_source_pkey" PRIMARY KEY("supplier_party_id","source"),
	CONSTRAINT "operator_firm_phone_source_known" CHECK ("source" in ('procurement-registry', 'food-sales-permit', 'bizno', 'naver-map', 'kakao-map', 'website', 'web-search', 'other')),
	CONSTRAINT "operator_firm_phone_source_text_when_other" CHECK (case when "source" = 'other' then "source_text" is not null and char_length(btrim("source_text")) between 1 and 40
        else "source_text" is null end),
	CONSTRAINT "operator_firm_phone_source_number_present" CHECK ("phone_number" is null or length(btrim("phone_number")) > 0),
	CONSTRAINT "operator_firm_phone_source_cleared_reason_known" CHECK ("cleared_reason" in ('wrong-number', 'refused', 'removed')),
	CONSTRAINT "operator_firm_phone_source_reason_when_cleared" CHECK (("phone_number" is null) = ("cleared_reason" is not null)),
	CONSTRAINT "operator_firm_phone_source_chosen_has_number" CHECK ("chosen_at" is null or "phone_number" is not null)
);
--> statement-breakpoint
-- 옛 표(`operator_firm_phone`)의 번호를 그 번호를 찾은 칸으로 옮긴다(ADR 0160 결정 5). 지금 화면에 보이던 번호가 배포 뒤에도 그대로 나오도록 모두 고른 번호로 둔다.
-- 찾은 곳을 적지 않은 번호는 찾은 곳을 지어내지 않고 `other`에 모른다고 적는다.
-- 색인, 외래 키, 통화 표의 열보다 먼저 옮긴다. 번호가 많아도 `principal`과 `operator_call`을 잠근 채 기다리게 하지 않는다.
INSERT INTO "app"."operator_firm_phone_source"
  ("supplier_party_id", "source", "source_text", "phone_number", "confirmed_on", "chosen_at", "saved_by_principal_id", "updated_at")
SELECT phone."supplier_party_id",
       coalesce(phone."source", 'other'),
       CASE WHEN phone."source" IS NULL THEN '찾은 곳 모름' ELSE phone."source_text" END,
       phone."phone_number",
       phone."confirmed_on",
       phone."updated_at",
       CASE WHEN phone."source" = 'procurement-registry' THEN NULL ELSE phone."updated_by_principal_id" END,
       phone."updated_at"
  FROM "app"."operator_firm_phone" phone;
--> statement-breakpoint
CREATE UNIQUE INDEX "operator_firm_phone_source_chosen_key" ON "app"."operator_firm_phone_source" ("supplier_party_id") WHERE "chosen_at" is not null;
--> statement-breakpoint
ALTER TABLE "app"."operator_firm_phone_source" ADD CONSTRAINT "operator_firm_phone_source_saved_by_fkey" FOREIGN KEY ("saved_by_principal_id") REFERENCES "app"."principal"("principal_id");
--> statement-breakpoint
ALTER TABLE "app"."operator_call" ADD COLUMN "phone_source" varchar(24);
--> statement-breakpoint
ALTER TABLE "app"."operator_call" ADD CONSTRAINT "operator_call_phone_source_known" CHECK ("phone_source" in ('procurement-registry', 'food-sales-permit', 'bizno', 'naver-map', 'kakao-map', 'website', 'web-search', 'other'));
