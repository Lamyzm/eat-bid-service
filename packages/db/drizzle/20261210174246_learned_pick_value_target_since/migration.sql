-- drizzle-kit은 DROP VIEW + CREATE VIEW를 낸다. DROP하면 eatbid_dataplane의 SELECT grant가 사라져 다음 db-provisioning
-- 실행 전까지 값 build가 권한 오류로 죽으므로, 기존 네 열의 이름·순서·타입을 지키고 끝에 열 하나를 붙이는 CREATE OR REPLACE로 고쳤다(#628).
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
  );