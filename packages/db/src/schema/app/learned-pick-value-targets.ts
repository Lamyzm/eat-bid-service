/**
 * @module 책임: 학습 값을 계산할 업체(`app.learned_pick_value_target`)를 이용권·등록·사업자번호 대조에서 읽을 때마다 파생한다.
 *
 * 계산 대상은 "이용권이 살아 있는 계정에 등록된, 업체로 이어진 사업장 전부"다(#827). 계정이 사업장을 등록하면 그 사업장이 값을 받는다 —
 * 계정마다 값 받는 업체 하나를 고르는 지정은 쓰지 않는다. 같은 업체가 여러 계정에 등록돼도 계정마다 한 줄씩 나오고, 값은 업체 단위라
 * dataplane이 업체로 한 번만 계산한다. 이벤트 때 표에 적어 두면 등록 뒤 처음 eaT 명단에 나온 업체가 영영 빠지고 끝난 계정 업체가 계속
 * 계산되므로, 표가 아니라 view로 둔다. dataplane은 이 view의 SELECT만 받는다 — view는 소유자 권한으로 바닥 표를 읽으므로 dataplane이
 * 이용권·사업장 표 자체에 닿지 않는다(`infra/base/db-provisioning.sql`).
 *
 * 이 view는 이용권과 등록까지만 안다. 값을 만들 공고는 dataplane이 계정의 자리(`app.account_seat`)를 이어 그 지역에 열린 것만 고르고, 자리가 없는
 * 계정의 업체는 여기에 있어도 계산하지 않는다(ADR 0156 결정 14).
 *
 * 규칙의 권위는 서버다. 사업자번호→업체 대조는 `registered-business-queries.ts`의 `readBusinesses`(두 표기 정확 대조, 업체가 둘 이상이면
 * 잇지 않음, ADR 0032 §7), 이용권은 `drizzle-account-pass-store.ts`의 판정(취소 안 됨, `[시작, 끝)`)이다. 같은 번호가 다른 계정에 있어도
 * 빼지 않는다(#473). 둘 중 하나를 바꾸면 이 view와 둘을 묶는 서버 통합 시험을 같은 변경에서 고친다.
 *
 * `target_since`는 값 지연 감시(`apps/dataplane/src/eatbid/monitoring/expectations.py`)가 "이 줄이 언제부터 대상이었나"를 가늠하는
 * 열이다(#628). view는 질의 시각으로 만들어 이력이 없고, dataplane은 바닥 표를 읽지 못하므로 시각을 여기서 낸다. 정확한 시각이 아니라
 * 늦은 쪽으로 기운 값이다 — 이 줄을 만든 사건(지금 이용권 줄의 시작, 등록, 업체 첫 관측) 중 가장 늦은 시각이다. 이르게 잡으면 회차 뒤에
 * 생긴 대상을 "회차가 놓쳤다"고 거짓 경보하고, 늦게 잡으면 경보가 한 회차 늦을 뿐이다.
 */
import { sql } from "drizzle-orm";
import { bigint, text, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";

export const learnedPickValueTarget = appSchema
  .view("learned_pick_value_target", {
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // 지금은 늘 `registered`다. 옛 값(`designated`·`first-business`)을 가르던 지정은 #827에서 걷었다. 열은 dataplane grant를 지키려고
    // CREATE OR REPLACE로 바꾸느라 남긴다(열을 빼면 DROP VIEW가 필요하다).
    source: text("source").notNull(),
    // 이 줄이 대상이 된 시각의 늦은 쪽 값이다(위 모듈 설명). 감시만 읽는다.
    targetSince: timestamp("target_since", { withTimezone: true }).notNull(),
  })
  .as(sql`
    with passed_workspace as (
      -- 판정 시각은 질의 시각이다. 치우는 예약 작업 없이 기간이 지나면 저절로 빠진다(ADR 0089 결정 2).
      -- 살아 있는 줄끼리는 겹치지 않으므로(account_pass_no_overlap) 계정마다 지금을 품는 줄은 하나다.
      select distinct on (pass.workspace_id) pass.workspace_id, pass.starts_at as pass_started_at
        from app.account_pass pass
       where pass.canceled_at is null
         and pass.starts_at <= now()
         and pass.ends_at > now()
       order by pass.workspace_id, pass.starts_at desc
    ),
    linked_business as (
      select registration.workspace_id,
             registration.registered_business_id,
             registration.registered_at,
             party.supplier_party_id,
             party.supplier_created_at,
             passed_workspace.pass_started_at
        from app.registered_business registration
        join passed_workspace using (workspace_id)
       cross join lateral (
         select count(distinct supplier.supplier_party_id) as supplier_party_count,
                min(supplier.supplier_party_id) as supplier_party_id,
                max(supplier.created_at) as supplier_created_at
           from core.code_scheme scheme
           join core.code_value value
             on value.code_scheme_id = scheme.code_scheme_id
            and value.code in (
                  registration.business_number::text,
                  substr(registration.business_number::text, 1, 3) || '-'
                    || substr(registration.business_number::text, 4, 2) || '-'
                    || substr(registration.business_number::text, 6, 5)
                )
           join core.supplier_party supplier
             on supplier.business_number_code_value_id = value.code_value_id
          where scheme.namespace = 'eat:business-number'
       ) party
       where registration.revoked_at is null
         -- 한 번호가 업체 둘을 가리키면 어느 쪽인지 원본이 말해 주지 않으므로 잇지 않는다(서버의 evidence-conflict).
         and party.supplier_party_count = 1
    )
    select business.workspace_id,
           business.registered_business_id,
           business.supplier_party_id,
           'registered'::text as source,
           greatest(business.pass_started_at, business.registered_at, business.supplier_created_at) as target_since
      from linked_business business
  `);
