-- 계정 이용권의 기간 겹침 금지와, 판정 교체 전 지금 값을 받는 계정의 이용권 옮기기(ADR 0089 결정 2·8).
-- Drizzle 스키마는 부분 exclusion constraint를 선언하지 못하므로 `drizzle-kit generate --custom`으로 만든 이 파일이 저작자다.
-- 다음 generate는 snapshot만 비교하므로 이 제약을 모르고 지우지도 않는다. 제약이 살아 있는지는 account-pass 통합 테스트가 지킨다.
--
-- btree_gist는 시장 자리 마이그레이션(20261104162927)이 이미 `app`에 만들었다. 같은 문장을 두는 것은 이 파일만 따로 읽어도
-- 무엇에 기대는지 보이게 하려는 것이고, 있으면 아무 일도 하지 않는다.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA app;
--> statement-breakpoint
-- 한 계정의 취소되지 않은 기간끼리는 겹칠 수 없다. 범위는 기본 `[)`라 연장 줄(앞 줄 끝 = 새 줄 시작)은 맞닿을 뿐 겹치지 않는다.
-- 취소한 줄은 판정에서 빠지므로 제약에서도 뺀다 — 무른 연장 자리에 다시 연장할 수 있어야 한다.
ALTER TABLE "app"."account_pass" ADD CONSTRAINT "account_pass_no_overlap" EXCLUDE USING gist (
	"workspace_id" WITH =,
	tstzrange("starts_at", "ends_at") WITH &&
) WHERE ("canceled_at" IS NULL);
--> statement-breakpoint
-- 판정 교체 전에 지금 값을 받는 계정(활성 시장 자리가 지금 살아 있고 학습 맞춤 스위치가 켜진 계정)에 이용권 줄을 만든다.
-- 그러지 않으면 판정이 이용권으로 바뀌는 배포 순간 그 계정의 값이 멈춘다. 계정 번호를 적지 않고 조건으로 고른다 — 2026-12-09 운영
-- 읽기 전용 확인으로는 workspace 1 하나이고(자리 셋, 끝 2027-03-07 0시 KST), 배포 시각의 사실이 이것과 달라도 같은 규칙이 맞다.
-- 기간은 그 계정의 살아 있는 활성 자리 가운데 가장 이른 시작부터 가장 늦은 끝까지다. 사유는 운영자가 결제 없이 연 자리였으므로 시범이다.
INSERT INTO "app"."account_pass" ("workspace_id", "starts_at", "ends_at", "reason", "memo", "created_at")
SELECT seat."workspace_id", min(seat."starts_at"), max(seat."ends_at"), 'pilot', '시장 자리에서 옮김(ADR 0089 결정 8)', now()
  FROM "app"."market_seat" seat
 WHERE seat."state" = 'active'
   AND seat."starts_at" <= now()
   AND now() < seat."ends_at"
   AND EXISTS (
     SELECT 1 FROM "app"."learned_pick_enablement" enablement
      WHERE enablement."workspace_id" = seat."workspace_id" AND enablement."disabled_at" IS NULL
   )
 GROUP BY seat."workspace_id";
--> statement-breakpoint
INSERT INTO "app"."account_pass_event"
  ("account_pass_id", "workspace_id", "kind", "occurred_at", "reason", "memo", "next_ends_at")
SELECT pass."account_pass_id", pass."workspace_id", 'migrated', pass."created_at", pass."reason", pass."memo", pass."ends_at"
  FROM "app"."account_pass" pass;
