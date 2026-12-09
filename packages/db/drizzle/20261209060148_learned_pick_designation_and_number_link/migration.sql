CREATE TABLE "app"."business_number_link" (
	"business_number_link_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."business_number_link_business_number_link_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"business_number" char(10) NOT NULL,
	"workspace_id" bigint NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	"decided_by_principal_id" bigint NOT NULL,
	"cause" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_principal_id" bigint,
	CONSTRAINT "business_number_link_number_digits" CHECK ("business_number" ~ '^[0-9]{10}$'),
	CONSTRAINT "business_number_link_cause" CHECK ("cause" in ('link', 'relink')),
	CONSTRAINT "business_number_link_cancelled_complete" CHECK (("cancelled_at" is null) = ("cancelled_by_principal_id" is null)),
	CONSTRAINT "business_number_link_cancelled_order" CHECK ("cancelled_at" is null or "cancelled_at" >= "decided_at")
);
--> statement-breakpoint
CREATE TABLE "app"."learned_pick_designation" (
	"learned_pick_designation_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."learned_pick_designation_learned_pick_designation_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" bigint NOT NULL,
	"supplier_party_id" bigint NOT NULL,
	"designated_at" timestamp with time zone NOT NULL,
	"designated_by_principal_id" bigint NOT NULL,
	"cause" text NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by_principal_id" bigint,
	"ended_by_business_number_link_id" bigint,
	CONSTRAINT "learned_pick_designation_cause" CHECK ("cause" in ('operator', 'switch-migration', 'link-cancelled')),
	CONSTRAINT "learned_pick_designation_ended_complete" CHECK (("ended_at" is null) = ("ended_by_principal_id" is null)),
	CONSTRAINT "learned_pick_designation_ended_order" CHECK ("ended_at" is null or "ended_at" >= "designated_at"),
	CONSTRAINT "learned_pick_designation_ended_by_link_closed" CHECK ("ended_by_business_number_link_id" is null or "ended_at" is not null)
);
--> statement-breakpoint
CREATE INDEX "business_number_link_number_idx" ON "app"."business_number_link" ("business_number","business_number_link_id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "learned_pick_designation_current_key" ON "app"."learned_pick_designation" ("workspace_id") WHERE "ended_at" is null;--> statement-breakpoint
CREATE INDEX "learned_pick_designation_workspace_idx" ON "app"."learned_pick_designation" ("workspace_id","learned_pick_designation_id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "app"."business_number_link" ADD CONSTRAINT "business_number_link_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."business_number_link" ADD CONSTRAINT "business_number_link_decided_by_principal_fkey" FOREIGN KEY ("decided_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."business_number_link" ADD CONSTRAINT "business_number_link_cancelled_by_principal_fkey" FOREIGN KEY ("cancelled_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_designation" ADD CONSTRAINT "learned_pick_designation_workspace_fkey" FOREIGN KEY ("workspace_id") REFERENCES "app"."workspace"("workspace_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_designation" ADD CONSTRAINT "learned_pick_designation_designated_by_principal_fkey" FOREIGN KEY ("designated_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_designation" ADD CONSTRAINT "learned_pick_designation_ended_by_principal_fkey" FOREIGN KEY ("ended_by_principal_id") REFERENCES "app"."principal"("principal_id");--> statement-breakpoint
ALTER TABLE "app"."learned_pick_designation" ADD CONSTRAINT "learned_pick_designation_ended_by_link_fkey" FOREIGN KEY ("ended_by_business_number_link_id") REFERENCES "app"."business_number_link"("business_number_link_id");--> statement-breakpoint
-- ADR 0089 결정 8: 지금 켜진 학습 맞춤 스위치를 명시 학습 지정으로 옮긴다. 켠 시각·켠 운영자를 그대로 잇고
-- 옛 스위치 줄은 지우지도 끄지도 않는다 — 값 판정을 바꾸는 배포(#377)까지 옛 경로가 그 줄을 읽는다.
-- 옮긴 줄이 없을 수 있는 환경(새 DB)에서는 아무것도 쓰지 않는다.
INSERT INTO "app"."learned_pick_designation" ("workspace_id", "supplier_party_id", "designated_at", "designated_by_principal_id", "cause")
SELECT "workspace_id", "supplier_party_id", "enabled_at", "enabled_by_principal_id", 'switch-migration'
  FROM "app"."learned_pick_enablement"
 WHERE "disabled_at" IS NULL;
