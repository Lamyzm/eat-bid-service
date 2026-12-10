/**
 * @module 책임: 학습 값을 계산할 업체(`app.learned_pick_value_target`)를 이용권·등록·사업자번호 대조·학습 지정에서 읽을 때마다 파생한다.
 *
 * 계산 대상은 "이용권이 살아 있는 계정의 학습 업체"다(ADR 0089 결정 6). 이벤트 때 표에 적어 두면 등록 뒤 처음 eaT 명단에 나온 업체가
 * 영영 빠지고 끝난 계정 업체가 계속 계산되므로, 표가 아니라 view로 둔다. dataplane은 이 view의 SELECT만 받는다 — view는 소유자
 * 권한으로 바닥 표를 읽으므로 dataplane이 이용권·사업장·지정 표 자체에 닿지 않는다(`infra/base/db-provisioning.sql`).
 *
 * 규칙의 권위는 서버다. 사업자번호→업체 대조는 `registered-business-queries.ts`의 `readBusinesses`(두 표기 정확 대조, 업체가 둘 이상이면
 * 잇지 않음, ADR 0032 §7), 학습 업체는 `number-holding.ts`의 `learnedFirmOf`(지정이 등록 업체로 이어지면 그 업체, 아니면 업체로 이어진
 * 첫 등록 사업장, ADR 0089 결정 4), 이용권은 `drizzle-account-pass-store.ts`의 판정(취소 안 됨, `[시작, 끝)`)이다. 같은 번호가 다른
 * 계정에 있어도 빼지 않는다(#473, 결정 3). 셋 중 하나를 바꾸면 이 view와 둘을 묶는 서버 통합 시험을 같은 변경에서 고친다.
 *
 * `target_since`는 값 지연 감시(`apps/dataplane/src/eatbid/monitoring/expectations.py`)가 "이 줄이 언제부터 대상이었나"를 가늠하는
 * 열이다(#628). view는 질의 시각으로 만들어 이력이 없고, dataplane은 바닥 표를 읽지 못하므로 시각을 여기서 낸다. 정확한 시각이 아니라
 * 늦은 쪽으로 기운 값이다 — 이 줄을 바꿀 수 있는 사건(지금 이용권 줄의 시작, 등록, 업체 첫 관측, 계정의 지정·지정 닫기, 사업장 빼기)
 * 중 가장 늦은 시각이다. 이르게 잡으면 회차 뒤에 생긴 대상을 "회차가 놓쳤다"고 거짓 경보하고, 늦게 잡으면 경보가 한 회차 늦을 뿐이다.
 */
import { sql } from "drizzle-orm";
import { bigint, text, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";

export const learnedPickValueTarget = appSchema
  .view("learned_pick_value_target", {
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    registeredBusinessId: bigint("registered_business_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    // `designated`는 운영자 지정, `first-business`는 지정이 없거나 지정 업체가 등록에서 빠져 첫 사업장으로 물러선 것이다.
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
    select distinct on (business.workspace_id)
           business.workspace_id,
           business.registered_business_id,
           business.supplier_party_id,
           case when business.supplier_party_id = designation.supplier_party_id
                then 'designated' else 'first-business' end as source,
           greatest(
             business.pass_started_at,
             business.registered_at,
             business.supplier_created_at,
             account_change.designation_changed_at,
             account_change.business_revoked_at
           ) as target_since
      from linked_business business
      left join app.learned_pick_designation designation
        on designation.workspace_id = business.workspace_id
       and designation.ended_at is null
      -- 지정을 바꾸거나 닫거나 사업장을 빼면 학습 업체가 다른 사업장으로 옮겨 갈 수 있다. 계정 단위로 가장 늦은 시각을 더한다.
     cross join lateral (
       select (select max(coalesce(changed.ended_at, changed.designated_at))
                 from app.learned_pick_designation changed
                where changed.workspace_id = business.workspace_id) as designation_changed_at,
              (select max(revoked.revoked_at)
                 from app.registered_business revoked
                where revoked.workspace_id = business.workspace_id) as business_revoked_at
     ) account_change
     order by business.workspace_id,
              coalesce(business.supplier_party_id = designation.supplier_party_id, false) desc,
              business.registered_at,
              business.registered_business_id
  `);
