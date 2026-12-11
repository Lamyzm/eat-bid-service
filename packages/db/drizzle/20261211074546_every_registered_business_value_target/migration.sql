-- drizzle-kit은 DROP VIEW + CREATE VIEW를 낸다. DROP하면 eatbid_dataplane의 SELECT grant가 사라져 다음 db-provisioning
-- 실행 전까지 값 build가 권한 오류로 죽으므로, 열 다섯의 이름·순서·타입을 지키는 CREATE OR REPLACE로 고쳤다(#628과 같은 방법, #827).
CREATE OR REPLACE VIEW "app"."learned_pick_value_target" AS (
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
  );