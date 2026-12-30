/**
 * @module 책임: 살아 있는 등록 사업장에 업체 대조·상호·같은 번호 여부를 붙이는 CTE와, 고객 한 명·목록 한 쪽의 사업장 줄을 읽는 SQL을 소유한다
 * (#384, #1445).
 *
 * 고객을 거르고 세는 조회(`operator-customer-queries.ts`)와 할 일 조회가 같은 CTE를 쓴다. 사업장의 업체 대조는 등록 조회
 * (`registered-business-queries.ts`)와 같은 정확 대조다.
 */
import { sql, type SQL } from "drizzle-orm";
import { maxSameNumberCustomers } from "@eatbid/contracts";

import { bigintArrayLiteral } from "../../../../../../platform/database/sql-values";
import { BUSINESS_NUMBER_SCHEME } from "../../../../../../platform/database/supplier-party-of-number";
import type { OperatorCustomerBusinessRow, OperatorCustomerListBusinessRow, OperatorSameNumberCustomerRow } from "../../../../application/operator-customer-reader";
import { UTC_INSTANT_FORMAT, at, count, identifier, instantOf, rows, textArray, type AccountDatabase, type Count } from "../../../../infrastructure/drizzle/account-sql";

/**
 * 등록 번호(`registration` 별칭)가 eaT 업체 사업자번호 코드와 맞는 두 표기(숫자만, 하이픈)다. 유사도나 부분 일치로 넓히지 않는다. 업체 화면의
 * 우리 고객도 같은 대조를 쓴다.
 */
export const businessNumberCandidates = sql`(
  registration.business_number::text,
  substr(registration.business_number::text, 1, 3) || '-'
    || substr(registration.business_number::text, 4, 2) || '-'
    || substr(registration.business_number::text, 6, 5)
)`;

/**
 * 살아 있는 등록마다 업체 대조·상호·같은 번호 여부·대표 사업장 차례를 붙인다. 상호는 업체가 하나로 대조됐을 때만 가장 최근 명단 줄에서
 * (업체, 개찰 시각) 색인으로 하나 읽는다.
 */
export const businessCte = sql`
  business as (
    select registration.workspace_id, registration.registered_business_id, registration.business_number,
           registration.registered_at, party.supplier_party_count, party.supplier_party_id
      from app.registered_business registration
      left join lateral (
        select count(distinct supplier.supplier_party_id) as supplier_party_count,
               min(supplier.supplier_party_id) as supplier_party_id
          from core.code_scheme scheme
          join core.code_value value
            on value.code_scheme_id = scheme.code_scheme_id
           and value.code in ${businessNumberCandidates}
          join core.supplier_party supplier on supplier.business_number_code_value_id = value.code_value_id
         where scheme.namespace = ${BUSINESS_NUMBER_SCHEME}
      ) party on true
     where registration.revoked_at is null
  ),
  shared_number as (
    select business_number
      from app.registered_business
     where revoked_at is null
     group by business_number
    having count(distinct workspace_id) > 1
  ),
  labeled as (
    select business.*,
           label.supplier_label,
           shared.business_number is not null as shared,
           row_number() over (
             partition by business.workspace_id order by business.registered_at, business.registered_business_id
           ) as position
      from business
      left join lateral (
        select bid.supplier_label
          from core.bid_submission bid
         where business.supplier_party_count = 1
           and bid.supplier_party_id = business.supplier_party_id
           and bid.supplier_label is not null
           and bid.supplier_label <> ''
         order by bid.opened_at desc
         limit 1
      ) label on true
      left join shared_number shared on shared.business_number = business.business_number
  )`;

type ListBusinessRowShape = Readonly<{
  registered_business_id: string | bigint;
  business_number: string;
  registered_at: string;
  supplier_party_id: string | bigint | null;
  supplier_party_count: Count;
  supplier_label: string | null;
  same_number_workspace_ids: readonly (string | bigint)[] | string;
}>;

/** 고객 한 명과 목록이 함께 읽는 사업장 칸이다. `labeled` 줄 위에서 읽는다. */
const listBusinessColumns: SQL = sql`
  labeled.registered_business_id, labeled.business_number,
  to_char(labeled.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as registered_at,
  labeled.supplier_party_id, labeled.supplier_party_count, labeled.supplier_label,
  array(
    select distinct other.workspace_id
      from app.registered_business other
     where other.business_number = labeled.business_number
       and other.revoked_at is null
       and other.workspace_id <> labeled.workspace_id
     order by other.workspace_id
     limit ${maxSameNumberCustomers}
  ) as same_number_workspace_ids`;

function sameNumberIdsOf(row: ListBusinessRowShape): readonly bigint[] {
  return textArray(
    Array.isArray(row.same_number_workspace_ids)
      ? row.same_number_workspace_ids.map(String)
      : String(row.same_number_workspace_ids),
  ).map((id) => identifier(id));
}

/** 읽은 사업장 줄이 가리키는 같은 번호 고객들의 이름 재료다. 같은 번호가 없으면 묻지 않는다. */
async function sameNumberCustomersOf(
  database: AccountDatabase,
  found: readonly ListBusinessRowShape[],
): Promise<ReadonlyMap<bigint, OperatorSameNumberCustomerRow>> {
  const ids = [...new Set(found.flatMap(sameNumberIdsOf))];
  if (ids.length === 0) return new Map();
  const asked = sql`any(${bigintArrayLiteral(ids)}::bigint[])`;
  const named = rows<{ workspace_id: string | bigint; operator_name: string | null; representative_label: string | null; business_count: Count }>(
    await database.execute(sql`
      with ${businessCte}
      select workspace.workspace_id, workspace.operator_name, summary.representative_label,
             coalesce(summary.business_count, 0) as business_count
        from app.workspace workspace
        left join (
          select workspace_id, count(*) as business_count,
                 max(supplier_label) filter (where position = 1) as representative_label
            from labeled
           where workspace_id = ${asked}
           group by workspace_id
        ) summary on summary.workspace_id = workspace.workspace_id
       where workspace.workspace_id = ${asked}
    `),
  );
  return new Map(named.map((row) => [identifier(row.workspace_id), {
    workspaceId: identifier(row.workspace_id),
    operatorName: row.operator_name,
    representativeLabel: row.representative_label,
    businessCount: count(row.business_count),
  }]));
}

function listBusiness(
  row: ListBusinessRowShape,
  customers: ReadonlyMap<bigint, OperatorSameNumberCustomerRow>,
): OperatorCustomerListBusinessRow {
  const supplier: OperatorCustomerBusinessRow["supplier"] = count(row.supplier_party_count) > 1
    ? { kind: "conflict" }
    : row.supplier_party_id === null
      ? { kind: "unobserved" }
      : { kind: "linked", supplierPartyId: identifier(row.supplier_party_id), label: row.supplier_label };
  return {
    registeredBusinessId: identifier(row.registered_business_id),
    businessNumber: row.business_number,
    registeredAt: instantOf(row.registered_at),
    supplier,
    // "이 사업장이 학습 값을 받는 업체로 이어졌나"다. 계정이 등록한 사업장은 모두 자기 업체의 학습 값을 받으므로(#827) 업체로 하나만 이어지면
    // 참이다 — 값 판정(`decide-learned-pick.ts`의 `firmsOf`)과 같은 규칙이다. 옛 스위치 표와 값 받는 업체 지정은 보지 않는다.
    learned: supplier.kind === "linked",
    sameNumberCustomers: sameNumberIdsOf(row).flatMap((id) => customers.get(id) ?? []),
  };
}

/** 고객 한 명의 사업장이다. 등록 차례(대표 사업장이 맨 앞)이고, 이번 달 넣은 공고 수를 함께 센다. */
export async function businessesOf(
  database: AccountDatabase,
  workspaceId: bigint,
  month: { readonly start: { toString(): string }; readonly end: { toString(): string } },
): Promise<readonly OperatorCustomerBusinessRow[]> {
  const found = rows<ListBusinessRowShape & { readonly bid_count: Count }>(await database.execute(sql`
    with ${businessCte}
    select ${listBusinessColumns},
           (
             select count(distinct bid.auction_attempt_id)
               from core.bid_submission bid
              where labeled.supplier_party_count = 1
                and bid.supplier_party_id = labeled.supplier_party_id
                and bid.opened_at >= ${at(month.start)}
                and bid.opened_at < ${at(month.end)}
           ) as bid_count
      from labeled
     where labeled.workspace_id = ${workspaceId}
     order by labeled.position
  `));
  const customers = await sameNumberCustomersOf(database, found);
  return found.map((row) => ({ ...listBusiness(row, customers), monthBidCount: count(row.bid_count) }));
}

/** 목록 한 쪽 고객의 사업장이다. 고객마다 등록 차례이고, 사업장이 없는 고객은 없다. 쪽 줄에만 읽는다. */
export async function businessesOfPage(
  database: AccountDatabase,
  workspaceIds: readonly bigint[],
): Promise<ReadonlyMap<bigint, readonly OperatorCustomerListBusinessRow[]>> {
  if (workspaceIds.length === 0) return new Map();
  const found = rows<ListBusinessRowShape & { readonly workspace_id: string | bigint }>(await database.execute(sql`
    with ${businessCte}
    select labeled.workspace_id, ${listBusinessColumns}
      from labeled
     where labeled.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])
     order by labeled.workspace_id, labeled.position
  `));
  const customers = await sameNumberCustomersOf(database, found);
  const byWorkspace = new Map<bigint, OperatorCustomerListBusinessRow[]>();
  for (const row of found) {
    const workspaceId = identifier(row.workspace_id);
    const businesses = byWorkspace.get(workspaceId);
    if (businesses === undefined) byWorkspace.set(workspaceId, [listBusiness(row, customers)]);
    else businesses.push(listBusiness(row, customers));
  }
  return byWorkspace;
}
