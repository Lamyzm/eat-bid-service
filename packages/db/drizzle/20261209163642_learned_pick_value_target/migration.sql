CREATE TABLE "mart"."learned_pick_value_firm" (
	"build_id" bigint,
	"supplier_party_id" bigint,
	"outcome" varchar(24) NOT NULL,
	CONSTRAINT "learned_pick_value_firm_pkey" PRIMARY KEY("build_id","supplier_party_id"),
	CONSTRAINT "learned_pick_value_firm_outcome_known" CHECK ("outcome" in ('computed', 'below-memory-minimum'))
);
--> statement-breakpoint
ALTER TABLE "mart"."learned_pick_value_firm" ADD CONSTRAINT "learned_pick_value_firm_build_id_build_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "mart"."build"("build_id");--> statement-breakpoint
CREATE VIEW "app"."learned_pick_value_target" AS (
    with passed_workspace as (
      -- 판정 시각은 질의 시각이다. 치우는 예약 작업 없이 기간이 지나면 저절로 빠진다(ADR 0089 결정 2).
      select distinct pass.workspace_id
        from app.account_pass pass
       where pass.canceled_at is null
         and pass.starts_at <= now()
         and pass.ends_at > now()
    ),
    linked_business as (
      select registration.workspace_id,
             registration.registered_business_id,
             registration.registered_at,
             party.supplier_party_id
        from app.registered_business registration
        join passed_workspace using (workspace_id)
       cross join lateral (
         select count(distinct supplier.supplier_party_id) as supplier_party_count,
                min(supplier.supplier_party_id) as supplier_party_id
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
                then 'designated' else 'first-business' end as source
      from linked_business business
      left join app.learned_pick_designation designation
        on designation.workspace_id = business.workspace_id
       and designation.ended_at is null
     order by business.workspace_id,
              coalesce(business.supplier_party_id = designation.supplier_party_id, false) desc,
              business.registered_at,
              business.registered_business_id
  );--> statement-breakpoint
CREATE TRIGGER "learned_pick_value_firm_build_is_building"
BEFORE INSERT OR UPDATE OR DELETE ON "mart"."learned_pick_value_firm"
FOR EACH ROW
EXECUTE FUNCTION "mart"."enforce_mart_row_build_is_building"();
