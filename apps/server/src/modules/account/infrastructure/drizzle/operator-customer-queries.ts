/**
 * @module 책임: 운영자 고객 목록의 거르기·정렬·쪽 나누기·칩 수와 고객 한 명의 사업장 줄을 PostgreSQL에서 한 번에 세어 읽는다(#384).
 *
 * 목록은 서버에서 거르고 자르고 센다(admin-area §12). "값 못 받는 사업장"처럼 읽을 때 만드는 값도 쪽 나누기 전에 계산해야 하므로 계정·
 * 사업장·이용권 끝·로그인 메일을 한 CTE로 묶는다. 사업장의 업체 대조는 등록 조회(`registered-business-queries.ts`)와 같은 정확 대조이고,
 * 이용권의 "가장 늦은 끝"은 이용권 규칙(`counted`)과 같은 정의 — 취소하지 않았고 비지 않은 줄 — 다.
 */
import { sql, type SQL } from "drizzle-orm";

import { AUTH_IDENTITY_ISSUER, AUTH_IDENTITY_PROVIDER } from "../../../../platform/auth/auth-identity";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { learnedFirmOf } from "../../../procurement/domain/number-holding";
import type {
  OperatorCustomerBusinessRow,
  OperatorCustomerFilter,
  OperatorCustomerQueryRecord,
  OperatorCustomerRow,
  OperatorCustomerStateCountsRecord,
} from "../../application/operator-customer-reader";
import { BUSINESS_NUMBER_SCHEME, UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";
import { newCustomerCondition } from "./new-customer-sql";

type Count = string | bigint | number;

function count(value: Count | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new TypeError("Database count is invalid");
  return parsed;
}

function at(instant: { toString(): string }): SQL {
  return sql`${instant.toString()}::timestamptz`;
}

/** 등록 조회와 같은 두 표기 정확 대조다. 유사도나 부분 일치로 넓히지 않는다. */
const businessNumberCandidates = sql`(
  registration.business_number::text,
  substr(registration.business_number::text, 1, 3) || '-'
    || substr(registration.business_number::text, 4, 2) || '-'
    || substr(registration.business_number::text, 6, 5)
)`;

/**
 * 살아 있는 등록마다 업체 대조·상호·같은 번호 여부·대표 사업장 차례를 붙인다. 상호는 업체가 하나로 대조됐을 때만 가장 최근 명단 줄에서
 * (업체, 개찰 시각) 색인으로 하나 읽는다.
 */
const businessCte = sql`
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
         order by bid.opened_at desc
         limit 1
      ) label on true
      left join shared_number shared on shared.business_number = business.business_number
  )`;

const memberCte = sql`
  member as (
    select membership.workspace_id,
           array_agg(auth_user.email order by membership.created_at, membership.principal_id) as emails
      from app.workspace_membership membership
      join app.identity_subject identity
        on identity.principal_id = membership.principal_id
       and identity.provider = ${AUTH_IDENTITY_PROVIDER}
       and identity.issuer = ${AUTH_IDENTITY_ISSUER}
      join app.auth_user auth_user on auth_user.id = identity.subject
     group by membership.workspace_id
  )`;

/**
 * 고객 한 줄의 거르기 재료다. 상태 말은 use case가 이용권 줄로 다시 정하고, 여기서는 같은 정의로 거르기만 한다. 기록 조각 조회
 * (`operator-customer-note-match-queries.ts`)도 목록과 같은 고객 집합에서 고르도록 이 CTE를 쓴다.
 */
export function customerCte(filter: OperatorCustomerFilter): SQL {
  return sql`
  with ${businessCte},
  ${memberCte},
  business_summary as (
    select workspace_id,
           count(*) as business_count,
           count(*) filter (where shared) as same_number_count,
           -- 같은 번호는 값을 막지 않는다(#473). 값이 안 나가는 사업장은 업체를 못 찾았거나 업체가 둘인 곳뿐이다.
           count(*) filter (where supplier_party_id is null or supplier_party_count > 1) as blocked_count,
           max(supplier_label) filter (where position = 1) as representative_label
      from labeled
     group by workspace_id
  ),
  pass_end as (
    select workspace_id, max(ends_at) as ends_at
      from app.account_pass
     where canceled_at is null and starts_at < ends_at
     group by workspace_id
  ),
  last_change as (
    select workspace_id, max(occurred_at) as occurred_at from app.account_pass_event group by workspace_id
  ),
  customer as (
    select workspace.workspace_id,
           workspace.operator_name,
           workspace.created_at,
           coalesce(member.emails, '{}'::text[]) as emails,
           coalesce(summary.business_count, 0) as business_count,
           coalesce(summary.same_number_count, 0) as same_number_count,
           coalesce(summary.blocked_count, 0) as blocked_count,
           summary.representative_label,
           pass_end.ends_at,
           case
             when pass_end.ends_at is null then 'none'
             when pass_end.ends_at <= ${at(filter.now)} then 'expired'
             when pass_end.ends_at <= ${at(filter.endingBefore)} then 'ending'
             else 'active'
           end as pass_state,
           ${newCustomerCondition(sql`workspace`)} as is_new,
           greatest(workspace.created_at, last_change.occurred_at, workspace.new_customer_dismissed_at) as changed_at,
           coalesce(workspace.operator_name, summary.representative_label) as sort_name
      from app.workspace workspace
      left join member on member.workspace_id = workspace.workspace_id
      left join business_summary summary on summary.workspace_id = workspace.workspace_id
      left join pass_end on pass_end.workspace_id = workspace.workspace_id
      left join last_change on last_change.workspace_id = workspace.workspace_id
  ),
  scoped as (
    select customer.*,
           customer.pass_state in ('active', 'ending') and customer.blocked_count > 0 as no_value
      from customer
     where ${queryCondition(filter)}
       and ${changedCondition(filter)}
  )`;
}

/** 대소문자를 가리지 않는 포함 검사다. `like`를 쓰지 않아 검색어의 `%`·`_`를 escape할 일이 없다. */
export function contains(column: SQL, text: string): SQL {
  return sql`strpos(lower(coalesce(${column}, '')), lower(${text})) > 0`;
}

function queryCondition(filter: OperatorCustomerFilter): SQL {
  const query = filter.query;
  if (query === null) return sql`true`;
  return sql`(${otherFieldMatch(query)} or ${noteMatch(query)})`;
}

/**
 * 연락 기록 글을 뺀 검색 칸이다. `customer`(또는 같은 열을 가진 `scoped`를 `customer`로 부른 것) 줄 위에서 읽는다. 기록 조각 조회는
 * 이 조건이 거짓인 고객만 고른다 — 다른 칸으로 걸린 줄은 왜 나왔는지 이미 보이므로 조각을 붙이지 않는다.
 */
export function otherFieldMatch(query: OperatorCustomerQueryRecord): SQL {
  // 숫자만 남긴 앞자리라 `like`의 특수 글자가 들어올 수 없다.
  const numberPrefix = query.businessNumberPrefix === null
    ? sql`false`
    : sql`exists (
        select 1 from labeled where labeled.workspace_id = customer.workspace_id
           and labeled.business_number like ${`${query.businessNumberPrefix}%`}
      )`;
  return sql`(
    customer.workspace_id::text = ${query.text}
    or ${contains(sql`customer.operator_name`, query.text)}
    or exists (
      select 1 from labeled where labeled.workspace_id = customer.workspace_id
         and ${contains(sql`labeled.supplier_label`, query.text)}
    )
    or ${numberPrefix}
    or exists (select 1 from unnest(customer.emails) as email(address) where ${contains(sql`email.address`, query.text)})
    or exists (
      select 1 from app.account_pass pass where pass.workspace_id = customer.workspace_id
         and (${contains(sql`pass.payer_name`, query.text)} or ${contains(sql`pass.memo`, query.text)})
    )
    or exists (
      select 1 from app.account_pass_event event where event.workspace_id = customer.workspace_id
         and ${contains(sql`event.memo`, query.text)}
    )
  )`;
}

/** 고객에게 남긴 연락 기록 글이다(#695). 숨긴 글은 찾지 않는다 — 숨기기는 그 글을 다시 보이지 않게 하려는 것이다. */
function noteMatch(query: OperatorCustomerQueryRecord): SQL {
  return sql`exists (
    select 1 from app.operator_note note where note.workspace_id = customer.workspace_id
       and note.retracted_at is null
       and ${contains(sql`note.body`, query.text)}
  )`;
}

function changedCondition(filter: OperatorCustomerFilter): SQL {
  return filter.changed === "all" ? sql`true` : sql`customer.changed_at >= ${at(filter.changedSince)}`;
}

function stateCondition(filter: OperatorCustomerFilter): SQL {
  switch (filter.state) {
    case "all":
      return sql`true`;
    case "new":
      return sql`scoped.is_new`;
    case "active":
      return sql`scoped.pass_state in ('active', 'ending')`;
    case "ending":
      return sql`scoped.pass_state = 'ending'`;
    case "expired":
      return sql`scoped.pass_state = 'expired'`;
    case "no-value":
      return sql`scoped.no_value`;
  }
}

/** 정렬마다 끝은 고객 번호다 — 같은 값끼리 쪽이 바뀌어도 줄 차례가 흔들리지 않는다. */
function ordering(filter: OperatorCustomerFilter): SQL {
  switch (filter.sort) {
    case "ends":
      // 아직 안 끝난 고객을 끝이 가까운 순으로, 그다음 최근에 끝난 고객, 마지막에 이용권 없는 고객이다.
      return sql`(scoped.ends_at is null), (scoped.ends_at <= ${at(filter.now)}),
        case when scoped.ends_at > ${at(filter.now)} then scoped.ends_at end asc,
        scoped.ends_at desc, scoped.workspace_id`;
    case "joined":
      return sql`scoped.created_at desc, scoped.workspace_id desc`;
    case "name":
      return sql`(scoped.sort_name is null), scoped.sort_name collate "C", scoped.workspace_id`;
    case "number":
      return sql`scoped.workspace_id`;
  }
}

type CustomerRowShape = Readonly<{
  workspace_id: string | bigint;
  operator_name: string | null;
  representative_label: string | null;
  created_at: string;
  emails: readonly string[] | string;
  business_count: Count;
  same_number_count: Count;
  blocked_count: Count;
  is_new: boolean;
  total: Count;
}>;

/** driver가 text[]를 배열로 주지 않고 리터럴 문자열로 줄 때가 있어 둘 다 받는다. 메일에는 `,`·`"`가 없다(공급자가 검증한 주소). */
function textArray(value: readonly string[] | string): readonly string[] {
  if (Array.isArray(value)) return value;
  const inner = String(value).replace(/^\{|\}$/g, "");
  return inner === "" ? [] : inner.split(",").map((item) => item.replace(/^"|"$/g, ""));
}

export async function findCustomerPage(
  database: AccountDatabase,
  filter: OperatorCustomerFilter,
): Promise<{ readonly rows: readonly OperatorCustomerRow[]; readonly total: number; readonly counts: OperatorCustomerStateCountsRecord }> {
  const page = rows<CustomerRowShape>(await database.execute(sql`
    ${customerCte(filter)}
    select scoped.workspace_id, scoped.operator_name, scoped.representative_label,
           to_char(scoped.created_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as created_at,
           scoped.emails, scoped.business_count, scoped.same_number_count, scoped.blocked_count, scoped.is_new,
           count(*) over () as total
      from scoped
     where ${stateCondition(filter)}
     order by ${ordering(filter)}
     limit ${filter.limit} offset ${filter.offset}
  `));
  const counted = rows<Record<keyof OperatorCustomerStateCountsRecord, Count>>(await database.execute(sql`
    ${customerCte(filter)}
    select count(*) as "all",
           count(*) filter (where is_new) as "new",
           count(*) filter (where pass_state in ('active', 'ending')) as "active",
           count(*) filter (where pass_state = 'ending') as "ending",
           count(*) filter (where pass_state = 'expired') as "expired",
           count(*) filter (where no_value) as "noValue"
      from scoped
  `))[0];
  const counts: OperatorCustomerStateCountsRecord = {
    all: count(counted?.all),
    new: count(counted?.new),
    active: count(counted?.active),
    ending: count(counted?.ending),
    expired: count(counted?.expired),
    noValue: count(counted?.noValue),
  };
  const ids = page.map((row) => identifier(row.workspace_id));
  const bids = await monthBidCounts(database, ids, filter.monthStart, filter.monthEnd);
  // 쪽을 넘긴 요청(끝보다 뒤 쪽)은 줄이 없어 창 함수의 전체 수를 못 읽는다. 그때는 칩 수에서 같은 거르기의 수를 쓴다.
  const total = page[0] === undefined ? stateTotal(counts, filter) : count(page[0].total);
  return {
    rows: page.map((row) => ({
      workspaceId: identifier(row.workspace_id),
      operatorName: row.operator_name,
      representativeLabel: row.representative_label,
      createdAt: instantOf(row.created_at),
      loginEmails: textArray(row.emails),
      businessCount: count(row.business_count),
      sameNumberBusinessCount: count(row.same_number_count),
      blockedBusinessCount: count(row.blocked_count),
      isNew: row.is_new,
      monthBidCount: bids.get(identifier(row.workspace_id)) ?? 0,
    })),
    total,
    counts,
  };
}

function stateTotal(counts: OperatorCustomerStateCountsRecord, filter: OperatorCustomerFilter): number {
  switch (filter.state) {
    case "all": return counts.all;
    case "new": return counts.new;
    case "active": return counts.active;
    case "ending": return counts.ending;
    case "expired": return counts.expired;
    case "no-value": return counts.noValue;
  }
}

/**
 * 이번 달 개찰한 공고 가운데 고객 사업장(하나로 대조된 업체)이 실제로 넣은 공고 수다. 쪽 줄에만 센다 — 업체마다 (업체, 개찰 시각) 색인
 * 범위 하나라 수백 고객 전체를 셀 까닭이 없다.
 */
async function monthBidCounts(
  database: AccountDatabase,
  workspaceIds: readonly bigint[],
  monthStart: { toString(): string },
  monthEnd: { toString(): string },
): Promise<ReadonlyMap<bigint, number>> {
  if (workspaceIds.length === 0) return new Map();
  const result = rows<{ workspace_id: string | bigint; bid_count: Count }>(await database.execute(sql`
    with ${businessCte}
    select business.workspace_id, count(distinct bid.auction_attempt_id) as bid_count
      from business
      join core.bid_submission bid
        on bid.supplier_party_id = business.supplier_party_id
       and bid.opened_at >= ${at(monthStart)}
       and bid.opened_at < ${at(monthEnd)}
     where business.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])
       and business.supplier_party_count = 1
     group by business.workspace_id
  `));
  return new Map(result.map((row) => [identifier(row.workspace_id), count(row.bid_count)]));
}

type BusinessRowShape = Readonly<{
  registered_business_id: string | bigint;
  business_number: string;
  registered_at: string;
  supplier_party_id: string | bigint | null;
  supplier_party_count: Count;
  supplier_label: string | null;
  same_number_workspace_ids: readonly (string | bigint)[] | string;
  bid_count: Count;
}>;

/** 고객이 없으면 null이다. 사업장은 등록 차례(대표 사업장이 맨 앞)다. */
export async function findCustomer(
  database: AccountDatabase,
  workspaceId: bigint,
  month: { readonly start: { toString(): string }; readonly end: { toString(): string } },
): Promise<{
  readonly operatorName: string | null;
  readonly createdAt: string;
  readonly members: readonly { readonly email: string; readonly joinedAt: string }[];
  readonly businesses: readonly OperatorCustomerBusinessRow[];
} | null> {
  const workspace = rows<{ operator_name: string | null; created_at: string; designated_supplier_party_id: string | bigint | null }>(
    await database.execute(sql`
      select workspace.operator_name, to_char(workspace.created_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as created_at,
             designation.supplier_party_id as designated_supplier_party_id
        from app.workspace workspace
        left join app.learned_pick_designation designation
          on designation.workspace_id = workspace.workspace_id
         and designation.ended_at is null
       where workspace.workspace_id = ${workspaceId}
    `),
  )[0];
  if (!workspace) return null;
  const members = rows<{ email: string; joined_at: string }>(await database.execute(sql`
    select auth_user.email, to_char(membership.created_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as joined_at
      from app.workspace_membership membership
      join app.identity_subject identity
        on identity.principal_id = membership.principal_id
       and identity.provider = ${AUTH_IDENTITY_PROVIDER}
       and identity.issuer = ${AUTH_IDENTITY_ISSUER}
      join app.auth_user auth_user on auth_user.id = identity.subject
     where membership.workspace_id = ${workspaceId}
     order by membership.created_at, membership.principal_id
  `));
  const businesses = rows<BusinessRowShape>(await database.execute(sql`
    with ${businessCte}
    select labeled.registered_business_id, labeled.business_number,
           to_char(labeled.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as registered_at,
           labeled.supplier_party_id, labeled.supplier_party_count, labeled.supplier_label,
           array(
             select distinct other.workspace_id
               from app.registered_business other
              where other.business_number = labeled.business_number
                and other.revoked_at is null
                and other.workspace_id <> labeled.workspace_id
              order by other.workspace_id
           ) as same_number_workspace_ids,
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
  // `learned`는 "이 사업장이 계정의 값 받는 업체"다(ADR 0090 결정 10). 값 판정과 같은 규칙(`learnedFirmOf`: 지금 지정이 업체로 이어진
  // 사업장이면 그 업체, 아니면 업체로 이어진 첫 등록 사업장)을 같은 함수로 부른다 — SQL로 다시 적으면 두 규칙이 갈라져 화면이 값과 다른
  // 업체를 가리킨다. 옛 스위치 표는 보지 않는다. 같은 번호는 값을 막지 않으므로(#473) 모든 사업장이 값을 받는다(`holds: true`).
  const linkedSupplierOf = (row: BusinessRowShape) =>
    count(row.supplier_party_count) === 1 && row.supplier_party_id !== null ? identifier(row.supplier_party_id) : null;
  const learnedFirm = learnedFirmOf(
    businesses.map((row) => ({
      registeredBusinessId: identifier(row.registered_business_id),
      supplierPartyId: linkedSupplierOf(row),
      holds: true,
    })),
    workspace.designated_supplier_party_id === null ? null : identifier(workspace.designated_supplier_party_id),
  );
  return {
    operatorName: workspace.operator_name,
    createdAt: workspace.created_at,
    members: members.map((member) => ({ email: member.email, joinedAt: member.joined_at })),
    businesses: businesses.map((row) => ({
      registeredBusinessId: identifier(row.registered_business_id),
      businessNumber: row.business_number,
      registeredAt: instantOf(row.registered_at),
      supplier: count(row.supplier_party_count) > 1
        ? { kind: "conflict" as const }
        : row.supplier_party_id === null
          ? { kind: "unobserved" as const }
          : { kind: "linked" as const, supplierPartyId: identifier(row.supplier_party_id), label: row.supplier_label },
      learned: learnedFirm !== null && linkedSupplierOf(row) === learnedFirm.supplierPartyId,
      sameNumberWorkspaceIds: textArray(
        Array.isArray(row.same_number_workspace_ids)
          ? row.same_number_workspace_ids.map(String)
          : String(row.same_number_workspace_ids),
      ).map((id) => identifier(id)),
      monthBidCount: count(row.bid_count),
    })),
  };
}

/** 고객이 없으면 false다. */
export async function renameCustomer(database: AccountDatabase, workspaceId: bigint, operatorName: string | null): Promise<boolean> {
  const updated = rows<{ workspace_id: string | bigint }>(await database.execute(sql`
    update app.workspace set operator_name = ${operatorName} where workspace_id = ${workspaceId} returning workspace_id
  `));
  return updated.length > 0;
}
