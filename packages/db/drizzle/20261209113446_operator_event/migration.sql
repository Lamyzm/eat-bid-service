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
ALTER TABLE "monitoring"."notification" DROP CONSTRAINT "monitoring_notification_kind", ADD CONSTRAINT "monitoring_notification_kind" CHECK ("kind" in ('opened', 'repeat', 'resolved', 'digest', 'new_customer', 'operator_morning'));--> statement-breakpoint
-- 이 줄부터는 손으로 더한 채우기다(drizzle-kit이 만들지 않는다). 이용권 옮기기(20261209043839)가 만든 이용권은 운영 사건 없이 생겼다.
-- 그대로 두면 감시의 만료 7일 전 알림이 그 계정을 모른다 — 감시는 사건 표만 읽기 때문이다(ADR 0089 결정 10). 살아 있는(취소되지 않은)
-- 이용권을 가진 계정마다 지금 끝을 담은 이용권 사건 한 줄을 만든다. 상호는 비운다 — 알림은 고객 번호로 부르고, 운영자가 이용권을 다시
-- 쓰면 서버가 그때의 상호를 담는다. 새 고객 사건은 만들지 않는다 — 이미 처리된 고객을 새 고객으로 알리지 않는다.
INSERT INTO "app"."operator_event" ("workspace_id", "kind", "occurred_at", "account_pass_ends_at")
SELECT pass."workspace_id", 'account_pass_changed', now(), max(pass."ends_at")
  FROM "app"."account_pass" pass
 WHERE pass."canceled_at" IS NULL
 GROUP BY pass."workspace_id";
