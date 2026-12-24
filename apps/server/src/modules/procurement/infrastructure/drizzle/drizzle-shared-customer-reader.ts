/**
 * @module 책임: 함께 넣은 고객 port를 사업장 공고 집합(투찰 → 넣을 지역)과 그 교집합의 집합 SQL로 구현한다(admin-ia spec §3, #707).
 *
 * 투찰 집합은 업체 장부(`auctionLedgerBySupplierQuery`)와 같은 규칙으로 고른다 — 회차 요약이 고른 개정본 명단에 그 업체 투찰이 있는 회차. 업체 화면이 두
 * 수를 나란히 보이므로 build 뒤에 수집한 결과도 장부와 같은 관계(ADR 0139)로 읽는다. 사업자번호→업체 대조는 계정 모듈의 조각 하나를 그대로 쓴다(ADR 0032 §7).
 */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { sql, type SQL } from "drizzle-orm";

import { supplierPartyOf } from "../../../account/infrastructure/drizzle/registered-business-queries";
import { rows, type AccountDatabase } from "../../../account/infrastructure/drizzle/account-sql";
import { roundSummaryRelation, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../../../../platform/database/round-summary/round-summary-source";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type {
  SharedAttemptRecord,
  SharedBasisRecord,
  SharedBusinessRecord,
  SharedComparisonRecord,
  SharedCustomerReader,
  SharedFirmComparisonRecord,
  SharedPairRecord,
} from "../../application/shared-customer-reader";
import { postgresInstant } from "./drizzle-auction-reader";
import { windowPredicate } from "./drizzle-auction-ledger-reader";
import { ELIGIBILITY_AREA_ROLE } from "./eligibility-area-sql";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

type BusinessJson = Readonly<{
  registered_business_id: string;
  workspace_id: string;
  business_number: string;
  supplier_party_id: string | null;
  label: string | null;
  basis: SharedBasisRecord | null;
  attempt_count: number;
}>;

type PairJson = Readonly<{
  target_business_id: string;
  counterpart_business_id: string;
  shared_count: number;
  last_shared_at: string;
}>;

type AttemptRow = Readonly<{
  auction_attempt_id: string;
  opened_at: string;
  organization_label: string | null;
  display_bid_no: string | null;
  title: string | null;
  total: string | number;
}>;

/** 격리되지 않았고 개찰 시각이 창 안인 회차만 센다. 장부의 `ledgerRoundsCte` 거르기와 같은 조건이다. */
function usableSummary(window: AuctionLedgerWindow): SQL {
  return sql`summary.quarantine_reason is null
     and summary.opened_at is not null
     and ${windowPredicate(sql`summary.opened_at`, window)}`;
}

/**
 * 사업장마다 공고 집합이다. 업체 하나로 이어진 사업장은 그 업체 투찰(업체·개찰 시각 색인), 투찰이 하나도 없으면 운영자가 정한 넣을 지역
 * 코드로 열린 회차(참가제한지역 색인)다. 지역 코드는 참가제한지역 체계일 때만 쓴다 — `code_value_id`는 체계를 넘나드는 정수다(AGENTS 6).
 * 개정본이 여럿이어도 회차 요약은 공고 하나에 한 줄이라 공고 하나는 한 건이다.
 */
function attemptSetCtes(rounds: RoundSummaryRelation, window: AuctionLedgerWindow): SQL {
  return sql`
    bid_attempt as materialized (
      select distinct business.registered_business_id, summary.auction_attempt_id, summary.opened_at
        from business
        join core.bid_submission own_bid
          on own_bid.supplier_party_id = business.supplier_party_id
         and ${windowPredicate(sql`own_bid.opened_at`, window)}
        cross join ${rounds.at(sql`own_bid.auction_attempt_id`, (round) => sql`${round}.auction_revision_id = own_bid.auction_revision_id`)} summary
       where ${usableSummary(window)}
    ), area_attempt as materialized (
      select distinct business.registered_business_id, summary.auction_attempt_id, summary.opened_at
        from business
        join app.registered_business_eligibility_area chosen on chosen.registered_business_id = business.registered_business_id
        join core.code_value code on code.code_value_id = chosen.eligibility_area_code_value_id
        join core.code_scheme scheme
          on scheme.code_scheme_id = code.code_scheme_id
         and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
        join core.auction_revision_code_value link
          on link.code_value_id = chosen.eligibility_area_code_value_id
         and link.role = ${ELIGIBILITY_AREA_ROLE}
        -- 공고마다 한 줄씩 찾는 at()을 쓰지 않는다. 지역 코드의 지난 개정본을 모두 거치게 된다. 개찰 기간이 상수라 회차 요약을 기간으로 먼저 좁힐 수 있다.
        -- 요약에는 개정본 색인이 없어, 개정본에서 얻은 공고 번호도 조건에 넣는다. 지역이 좁고 기간이 길면 planner가 기본키로 찾는 쪽을 고를 수 있다.
        join core.auction_revision revision on revision.auction_revision_id = link.auction_revision_id
        join ${rounds.rows} summary
          on summary.auction_attempt_id = revision.auction_attempt_id
         and summary.auction_revision_id = link.auction_revision_id
       where not exists (select 1 from bid_attempt bid where bid.registered_business_id = business.registered_business_id)
         and ${usableSummary(window)}
    ), chosen_area as (
      -- 넣을 지역을 정했으면 창 안에 맞는 공고가 없어도 넣을 지역 기준이다. 0건과 셀 수 없음은 다르다(ADR 0094 결정 5).
      select distinct chosen.registered_business_id
        from business
        join app.registered_business_eligibility_area chosen on chosen.registered_business_id = business.registered_business_id
        join core.code_value code on code.code_value_id = chosen.eligibility_area_code_value_id
        join core.code_scheme scheme
          on scheme.code_scheme_id = code.code_scheme_id
         and scheme.namespace = ${CODE_SCHEME_NAMES.eligibilityArea}
    ), attempt as (
      select registered_business_id, auction_attempt_id, opened_at, 'bids' as basis from bid_attempt
      union all
      select registered_business_id, auction_attempt_id, opened_at, 'areas' as basis from area_attempt
    )`;
}

/** 업체 번호는 하나로 이어졌을 때만 싣는다. 둘이면 어느 쪽인지 모르므로 투찰 집합도 같은 업체 판정도 하지 않는다. */
function businessCte(filter: SQL): SQL {
  return sql`
    business as materialized (
      select registration.registered_business_id, registration.workspace_id, registration.business_number,
             registration.registered_at,
             case when party.supplier_party_count = 1 then party.supplier_party_id end as supplier_party_id
        from app.registered_business registration
        left join lateral ${supplierPartyOf(sql`registration.business_number`)} party on true
       where registration.revoked_at is null
         and ${filter}
    )`;
}

const instantText = (column: SQL) => sql`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

function compareQuery(rounds: RoundSummaryRelation, targets: readonly bigint[], counterparts: readonly bigint[], window: AuctionLedgerWindow): SQL {
  const targetIds = sql`${bigintArrayLiteral(targets)}::bigint[]`;
  const counterpartIds = sql`${bigintArrayLiteral(counterparts)}::bigint[]`;
  return sql`
    with ${businessCte(sql`(registration.workspace_id = any(${targetIds}) or registration.workspace_id = any(${counterpartIds}))`)},
    ${attemptSetCtes(rounds, window)},
    sized as (
      select registered_business_id, min(basis) as basis, count(*)::integer as attempt_count
        from attempt group by registered_business_id
    ), pair as (
      select target.registered_business_id as target_business_id,
             counterpart.registered_business_id as counterpart_business_id,
             count(*)::integer as shared_count, max(own.opened_at) as last_shared_at
        from business target
        join business counterpart
          on counterpart.workspace_id <> target.workspace_id
         -- 같은 업체가 두 계정에 있는 것은 경쟁이 아니다(ADR 0089 결정 5). 그건 같은 사업자번호 고객으로 따로 보인다. 업체를 못 찾은
         -- 번호끼리도 번호가 같으면 같은 업체다 — 업체 번호만 보면 null 둘이 서로 다른 업체로 잡힌다.
         and counterpart.business_number <> target.business_number
         and counterpart.supplier_party_id is distinct from coalesce(target.supplier_party_id, -1)
        join attempt own on own.registered_business_id = target.registered_business_id
        join attempt other
          on other.registered_business_id = counterpart.registered_business_id
         and other.auction_attempt_id = own.auction_attempt_id
       where target.workspace_id = any(${targetIds})
         and counterpart.workspace_id = any(${counterpartIds})
       group by target.registered_business_id, counterpart.registered_business_id
    )
    select
      (select coalesce(json_agg(json_build_object(
                'registered_business_id', business.registered_business_id::text,
                'workspace_id', business.workspace_id::text,
                'business_number', business.business_number,
                'supplier_party_id', business.supplier_party_id::text,
                'label', case when business.supplier_party_id is not null
                              then nullif(${supplierPartyLabelSql(sql`business.supplier_party_id`)}, '') end,
                'basis', coalesce(sized.basis, case when chosen_area.registered_business_id is not null then 'areas' end),
                'attempt_count', coalesce(sized.attempt_count, 0)
              ) order by business.workspace_id, business.registered_at, business.registered_business_id), '[]'::json)
         from business
         left join sized on sized.registered_business_id = business.registered_business_id
         left join chosen_area on chosen_area.registered_business_id = business.registered_business_id) as businesses,
      (select coalesce(json_agg(json_build_object(
                'target_business_id', pair.target_business_id::text,
                'counterpart_business_id', pair.counterpart_business_id::text,
                'shared_count', pair.shared_count,
                'last_shared_at', ${instantText(sql`pair.last_shared_at`)}
              )), '[]'::json)
         from pair) as pairs`;
}

/**
 * 업체 하나와 상대 계정 사업장의 쌍이다. 같은 업체(업체 번호나 사업자번호가 같음)인 상대 사업장은 세지 않는다 — 그 계정은 이 업체의 우리 고객이다.
 */
function compareFirmQuery(rounds: RoundSummaryRelation, supplierPartyId: bigint, counterparts: readonly bigint[], window: AuctionLedgerWindow): SQL {
  const counterpartIds = sql`${bigintArrayLiteral(counterparts)}::bigint[]`;
  return sql`
    with ${firmBusinessCte(supplierPartyId, counterpartIds)},
    ${attemptSetCtes(rounds, window)},
    sized as (
      select registered_business_id, min(basis) as basis, count(*)::integer as attempt_count
        from attempt group by registered_business_id
    ), pair as (
      select counterpart.registered_business_id as counterpart_business_id,
             count(*)::integer as shared_count, max(own.opened_at) as last_shared_at
        from business target
        join business counterpart
          on counterpart.workspace_id <> target.workspace_id
         and counterpart.business_number <> target.business_number
         and counterpart.supplier_party_id is distinct from target.supplier_party_id
        join attempt own on own.registered_business_id = target.registered_business_id
        join attempt other
          on other.registered_business_id = counterpart.registered_business_id
         and other.auction_attempt_id = own.auction_attempt_id
       where target.registered_business_id = ${FIRM_ROW_ID}::bigint
       group by counterpart.registered_business_id
    )
    select
      (select count(*) from business where registered_business_id = ${FIRM_ROW_ID}::bigint)::integer as firm_found,
      (select coalesce(sized.attempt_count, 0) from business
         left join sized on sized.registered_business_id = business.registered_business_id
        where business.registered_business_id = ${FIRM_ROW_ID}::bigint) as firm_attempt_count,
      (select coalesce(json_agg(json_build_object(
                'registered_business_id', business.registered_business_id::text,
                'workspace_id', business.workspace_id::text,
                'business_number', business.business_number,
                'supplier_party_id', business.supplier_party_id::text,
                'label', case when business.supplier_party_id is not null
                              then nullif(${supplierPartyLabelSql(sql`business.supplier_party_id`)}, '') end,
                'basis', coalesce(sized.basis, case when chosen_area.registered_business_id is not null then 'areas' end),
                'attempt_count', coalesce(sized.attempt_count, 0)
              ) order by business.workspace_id, business.registered_at, business.registered_business_id), '[]'::json)
         from business
         left join sized on sized.registered_business_id = business.registered_business_id
         left join chosen_area on chosen_area.registered_business_id = business.registered_business_id
        where business.registered_business_id <> ${FIRM_ROW_ID}::bigint) as businesses,
      (select coalesce(json_agg(json_build_object(
                'counterpart_business_id', pair.counterpart_business_id::text,
                'shared_count', pair.shared_count,
                'last_shared_at', ${instantText(sql`pair.last_shared_at`)}
              )), '[]'::json)
         from pair) as pairs`;
}

/**
 * 업체 한 곳 화면의 대상이다. 업체는 사업장이 아니지만 같은 집합 규칙(투찰 → 넣을 지역)과 같은 쌍 조건을 그대로 쓰려고, 사업장 자리에 번호
 * `-1`인 줄 하나로 놓는다. 넣을 지역은 사업장에만 있으므로 이 줄의 집합은 늘 그 업체의 투찰이다. 사업자번호는 core 관측 번호의 숫자만 쓴다.
 */
const FIRM_ROW_ID = -1n;

function firmRow(supplierPartyId: bigint): SQL {
  return sql`
    select ${FIRM_ROW_ID}::bigint as registered_business_id, ${FIRM_ROW_ID}::bigint as workspace_id,
           coalesce(replace(number.code, '-', ''), '') as business_number, null::timestamptz as registered_at,
           party.supplier_party_id
      from core.supplier_party party
      left join core.code_value number on number.code_value_id = party.business_number_code_value_id
     where party.supplier_party_id = ${supplierPartyId}::bigint`;
}

/** 상대 계정 사업장에 업체 줄을 더한 `business`다. */
function firmBusinessCte(supplierPartyId: bigint, counterpartIds: SQL): SQL {
  return sql`
    business as materialized (
      select registration.registered_business_id, registration.workspace_id, registration.business_number,
             registration.registered_at,
             case when party.supplier_party_count = 1 then party.supplier_party_id end as supplier_party_id
        from app.registered_business registration
        left join lateral ${supplierPartyOf(sql`registration.business_number`)} party on true
       where registration.revoked_at is null
         and registration.workspace_id = any(${counterpartIds})
      union all
      ${firmRow(supplierPartyId)}
    )`;
}

function attemptsQuery(
  rounds: RoundSummaryRelation,
  registeredBusinessId: bigint,
  counterpartWorkspaceId: bigint,
  window: AuctionLedgerWindow,
  limit: number,
): SQL {
  return sharedAttemptsQuery(
    rounds,
    businessCte(sql`(registration.registered_business_id = ${registeredBusinessId}::bigint
                     or registration.workspace_id = ${counterpartWorkspaceId}::bigint)`),
    registeredBusinessId,
    counterpartWorkspaceId,
    window,
    limit,
  );
}

function sharedAttemptsQuery(
  rounds: RoundSummaryRelation,
  business: SQL,
  targetBusinessId: bigint,
  counterpartWorkspaceId: bigint,
  window: AuctionLedgerWindow,
  limit: number,
): SQL {
  return sql`
    with ${business},
    ${attemptSetCtes(rounds, window)},
    target as (
      select * from business where registered_business_id = ${targetBusinessId}::bigint
    ), shared as (
      select distinct own.auction_attempt_id, own.opened_at
        from target
        join business counterpart
          on counterpart.workspace_id = ${counterpartWorkspaceId}::bigint
         and counterpart.workspace_id <> target.workspace_id
         and counterpart.business_number <> target.business_number
         and counterpart.supplier_party_id is distinct from coalesce(target.supplier_party_id, -1)
        join attempt own on own.registered_business_id = target.registered_business_id
        join attempt other
          on other.registered_business_id = counterpart.registered_business_id
         and other.auction_attempt_id = own.auction_attempt_id
    ), page as (
      select shared.*, count(*) over () as total
        from shared
       order by shared.opened_at desc, shared.auction_attempt_id desc
       limit ${limit}
    )
    select page.auction_attempt_id::text as auction_attempt_id, ${instantText(sql`page.opened_at`)} as opened_at, page.total,
           ${organizationLabelSql(sql`summary.organization_id`)} as organization_label,
           revision.display_bid_no, revision.title
      from page
      cross join ${rounds.at(sql`page.auction_attempt_id`)} summary
      join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
     order by page.opened_at desc, page.auction_attempt_id desc`;
}

function instantOf(value: string, column: string) {
  const parsed = postgresInstant(value);
  if (parsed === null) throw new TypeError(`함께 넣은 공고 ${column}이 비어 있다`);
  return parsed;
}

function businessOf(row: BusinessJson): SharedBusinessRecord {
  return {
    registeredBusinessId: bigintValue(row.registered_business_id),
    workspaceId: bigintValue(row.workspace_id),
    businessNumber: row.business_number,
    supplierPartyId: row.supplier_party_id === null ? null : bigintValue(row.supplier_party_id),
    label: row.label,
    basis: row.basis,
    attemptCount: row.attempt_count,
  };
}

function pairOf(row: PairJson): SharedPairRecord {
  return {
    targetBusinessId: bigintValue(row.target_business_id),
    counterpartBusinessId: bigintValue(row.counterpart_business_id),
    sharedCount: row.shared_count,
    lastSharedAt: instantOf(row.last_shared_at, "last_shared_at"),
  };
}

export class DrizzleSharedCustomerReader implements SharedCustomerReader {
  constructor(private readonly database: AccountDatabase) {}

  async compare(input: {
    readonly targetWorkspaceIds: readonly bigint[];
    readonly counterpartWorkspaceIds: readonly bigint[];
    readonly window: AuctionLedgerWindow;
  }): Promise<SharedComparisonRecord> {
    if (input.targetWorkspaceIds.length === 0) return { businesses: [], pairs: [] };
    const [row] = rows<{ businesses: readonly BusinessJson[]; pairs: readonly PairJson[] }>(await this.database.execute(
      compareQuery(await this.rounds(), input.targetWorkspaceIds, input.counterpartWorkspaceIds, input.window),
    ));
    return { businesses: (row?.businesses ?? []).map(businessOf), pairs: (row?.pairs ?? []).map(pairOf) };
  }

  async compareFirm(input: {
    readonly supplierPartyId: bigint;
    readonly counterpartWorkspaceIds: readonly bigint[];
    readonly window: AuctionLedgerWindow;
  }): Promise<SharedFirmComparisonRecord | null> {
    const [row] = rows<{
      firm_found: number;
      firm_attempt_count: number | null;
      businesses: readonly BusinessJson[];
      pairs: readonly Omit<PairJson, "target_business_id">[];
    }>(await this.database.execute(compareFirmQuery(await this.rounds(), input.supplierPartyId, input.counterpartWorkspaceIds, input.window)));
    if (row === undefined || Number(row.firm_found) === 0) return null;
    return {
      attemptCount: Number(row.firm_attempt_count ?? 0),
      businesses: row.businesses.map(businessOf),
      pairs: row.pairs.map((pair) => ({
        counterpartBusinessId: bigintValue(pair.counterpart_business_id),
        sharedCount: pair.shared_count,
        lastSharedAt: instantOf(pair.last_shared_at, "last_shared_at"),
      })),
    };
  }

  async firmAttempts(input: {
    readonly supplierPartyId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly window: AuctionLedgerWindow;
    readonly limit: number;
  }): Promise<{ readonly total: number; readonly rows: readonly SharedAttemptRecord[] }> {
    return this.attemptRows(sharedAttemptsQuery(
      await this.rounds(),
      firmBusinessCte(input.supplierPartyId, sql`array[${input.counterpartWorkspaceId}::bigint]`),
      FIRM_ROW_ID,
      input.counterpartWorkspaceId,
      input.window,
      input.limit,
    ));
  }

  async attempts(input: {
    readonly registeredBusinessId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly window: AuctionLedgerWindow;
    readonly limit: number;
  }): Promise<{ readonly total: number; readonly rows: readonly SharedAttemptRecord[] }> {
    return this.attemptRows(attemptsQuery(await this.rounds(), input.registeredBusinessId, input.counterpartWorkspaceId, input.window, input.limit));
  }

  /** 이 요청이 읽을 회차 요약이다. build 번호와 공고 목록을 값으로 넘기므로 뒤이은 문장이 다른 build를 보지 않는다. 활성 build가 없으면 줄이 없다. */
  private async rounds(): Promise<RoundSummaryRelation> {
    return roundSummaryRelation(await readRoundSummarySource(this.database));
  }

  private async attemptRows(query: SQL): Promise<{ readonly total: number; readonly rows: readonly SharedAttemptRecord[] }> {
    const found = rows<AttemptRow>(await this.database.execute(query));
    return {
      total: Number(found[0]?.total ?? 0),
      rows: found.map((row) => ({
        auctionAttemptId: bigintValue(row.auction_attempt_id),
        openedAt: instantOf(row.opened_at, "opened_at"),
        organizationLabel: observedLabel(row.organization_label),
        displayBidNo: observedLabel(row.display_bid_no),
        title: observedLabel(row.title),
      })),
    };
  }
}
