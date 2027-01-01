/**
 * @module 책임: 값 배정 순서 화면의 읽기 port를 `app.value_split_assignment`, 최신 개정본, 등록 사업장, 회차 요약과 명단에 대한 SQL로 구현한다(#1395).
 *
 * 쓰는 문장은 없다. 회차 사실은 결과 화면과 같은 조각(`ledgerRoundsCte`)에서 읽는다 — 식이 두 벌이면 같은 공고의 결과가 두 화면에서 갈린다.
 */
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../platform/database/latest-revision-order";
import { roundSummaryOf } from "../../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral, firstRow } from "../../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../../platform/database/supplier-party-of-number";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { EligibilityAreaRecord } from "../../../application/area-analysis-reader";
import { multipleText } from "../../../domain/market-position-pick";
import { positionBaseRelativeRate } from "../../../domain/bid-position-rule";
import { latestSoloBidCte, ledgerRoundsCte, roundFactOf, rowsOf, usableRate, type FactRow } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { eligibilityAreaCodeCte, eligibilityAreasLateral } from "../../../infrastructure/drizzle/eligibility-area-sql";
import { organizationLabelSql, supplierPartyLabelSql } from "../../../infrastructure/drizzle/organization-label-sql";
import {
  bigintValue,
  eligibilityAreaRecords,
  moneyValue,
  observedBidRateValue,
  observedLabel,
  type EligibilityAreaJson,
} from "../../../infrastructure/drizzle/postgres-row-values";
import { lowestBidAmount } from "../../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import type {
  ValueOrderBidRecord,
  ValueOrderBusinessRecord,
  ValueOrderLineRecord,
  ValueOrderNoticeHeadRecord,
  ValueOrderReader,
  ValueOrderRoundRecord,
  ValueOrderWindow,
} from "../../application/value-order-reader";
import { groupedBy } from "../../domain/grouped";
import { storedWinRatio } from "../../domain/value-order-tally";

type RoundsInput = Parameters<ValueOrderReader["rounds"]>[1];

type LineRow = Readonly<{
  workspace_id: string;
  registered_business_id: string;
  auction_attempt_id: string;
  base_amount: string;
  assignment_sequence: number;
  floor_rate: string;
  multiple_ten_thousandths: number;
  amount: string;
  expected_win_ratio: string | null;
  first_expected_win_ratio: string | null;
  expected_round_count: number | null;
  rule_version: string;
  assigned_at: string;
}>;

type BusinessRow = Readonly<{
  registered_business_id: string;
  business_number: string;
  supplier_party_id: string | null;
  supplier_party_count: number | string;
  label: string | null;
}>;

type HeadRow = Readonly<{ auction_attempt_id: string; opened_at: string | null; organization_label: string | null; item_label: string | null }>;

type RoundRow = Omit<FactRow, "supplier_party_id"> & Readonly<{
  asked_supplier_party_id: string | null;
  own_lowest_amount: string | null;
  own_lowest_valid_amount: string | null;
  source_failed: boolean;
}>;

/** 공고의 기관은 구매기관 역할이다. 공고 상세 머리와 같다. */
const PURCHASER_ROLE = "purchaser";
/** 원천 공고 상태 이름이다. 유찰은 넣은 업체가 있어도 명단이 오지 않아 이 상태로만 안다. */
const FAILED_STATUS_NAME = "유찰";

/** 시각을 UTC 글자로 받는다. 드라이버의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17). */
const utcText = (column: SQL) => sql`to_char(${column} at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const ids = (values: readonly bigint[]) => sql`${bigintArrayLiteral(values)}::bigint[]`;

export class DrizzleValueOrderReader implements ValueOrderReader {
  async firstAssignedAt(snapshot: TransactionHandle): Promise<Temporal.Instant | null> {
    const database = transactionDatabase(snapshot) as AuctionReadDatabase;
    const row = await firstRow<{ assigned_at: string | null }>(database, firstAssignedQuery());
    return row === undefined || row.assigned_at === null ? null : Temporal.Instant.from(row.assigned_at);
  }

  async lines(snapshot: TransactionHandle, window: ValueOrderWindow): Promise<readonly ValueOrderLineRecord[]> {
    return (await rowsOf<LineRow>(snapshot, valueOrderLinesQuery(window))).map(lineOf);
  }

  async areas(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, readonly EligibilityAreaRecord[]>> {
    if (auctionAttemptIds.length === 0) return new Map();
    const rows = await rowsOf<{ auction_attempt_id: string; areas: readonly EligibilityAreaJson[] | null }>(snapshot, valueOrderAreasQuery(auctionAttemptIds));
    return new Map(rows.flatMap((row) => {
      const areas = eligibilityAreaRecords(row.areas);
      return areas === null ? [] : [[bigintValue(row.auction_attempt_id), areas] as const];
    }));
  }

  async heads(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueOrderNoticeHeadRecord>> {
    if (auctionAttemptIds.length === 0) return new Map();
    return new Map((await rowsOf<HeadRow>(snapshot, valueOrderHeadsQuery(auctionAttemptIds))).map((row) => [bigintValue(row.auction_attempt_id), {
      openedAt: row.opened_at === null ? null : Temporal.Instant.from(row.opened_at),
      organizationLabel: observedLabel(row.organization_label),
      itemLabel: observedLabel(row.item_label),
    }]));
  }

  async businesses(snapshot: TransactionHandle, registeredBusinessIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueOrderBusinessRecord>> {
    if (registeredBusinessIds.length === 0) return new Map();
    return new Map((await rowsOf<BusinessRow>(snapshot, valueOrderBusinessesQuery(registeredBusinessIds))).map((row) => {
      const record = businessOf(row);
      return [record.registeredBusinessId, record];
    }));
  }

  async rounds(snapshot: TransactionHandle, input: RoundsInput): Promise<ReadonlyMap<bigint, ValueOrderRoundRecord>> {
    if (input.auctionAttemptIds.length === 0) return new Map();
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null) return new Map();
    const rows = await rowsOf<RoundRow>(snapshot, valueOrderRoundsQuery(rounds.rows, input));
    return new Map([...groupedBy(rows, (row) => bigintValue(row.auction_attempt_id))].map(([auctionAttemptId, group]) => [auctionAttemptId, {
      round: roundFactOf(group[0]),
      sourceFailed: group[0].source_failed,
      bids: new Map(group.flatMap((row) => bidOf(row))),
    }]));
  }
}

function firstAssignedQuery(): SQL {
  return sql`select ${utcText(sql`min(assignment.assigned_at)`)} as assigned_at from app.value_split_assignment assignment`;
}

/** 창 안의 줄에서 짝을 고르고, 창보다 앞선 줄이 있는 짝을 뺀다. 남은 짝의 줄은 창 밖의 것까지 모두 읽는다. */
function valueOrderLinesQuery(window: ValueOrderWindow): SQL {
  const from = sql`${window.from.toString()}::timestamptz`;
  return sql`
    with started as materialized (
      select distinct assignment.workspace_id, assignment.auction_attempt_id
        from app.value_split_assignment assignment
       where assignment.assigned_at >= ${from}
         and assignment.assigned_at < ${window.before.toString()}::timestamptz
         and not exists (
           select 1 from app.value_split_assignment earlier
            where earlier.workspace_id = assignment.workspace_id
              and earlier.auction_attempt_id = assignment.auction_attempt_id
              and earlier.assigned_at < ${from})
    )
    select assignment.workspace_id::text as workspace_id, assignment.registered_business_id::text as registered_business_id,
           assignment.auction_attempt_id::text as auction_attempt_id, assignment.base_amount::text as base_amount,
           assignment.assignment_sequence, assignment.floor_rate::text as floor_rate, assignment.multiple_ten_thousandths,
           assignment.amount::text as amount, assignment.expected_win_ratio::text as expected_win_ratio,
           assignment.first_expected_win_ratio::text as first_expected_win_ratio, assignment.expected_round_count,
           assignment.rule_version, ${utcText(sql`assignment.assigned_at`)} as assigned_at
      from started
      join app.value_split_assignment assignment
        on assignment.workspace_id = started.workspace_id
       and assignment.auction_attempt_id = started.auction_attempt_id
     order by assignment.value_split_assignment_id`;
}

function latestRevisions(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
      from unnest(${ids(auctionAttemptIds)}) as asked(auction_attempt_id)
      cross join lateral (
        select revision.auction_revision_id, revision.opened_at, revision.source_category_label
          from core.auction_revision revision
         where revision.auction_attempt_id = asked.auction_attempt_id
         order by ${latestRevisionOrder("revision")}
         limit 1
      ) latest`;
}

function valueOrderAreasQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}
    select asked.auction_attempt_id::text as auction_attempt_id, area.areas
    ${latestRevisions(auctionAttemptIds)}
    ${eligibilityAreasLateral(sql`latest.auction_revision_id`, "area")}`;
}

function valueOrderHeadsQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    select asked.auction_attempt_id::text as auction_attempt_id, ${utcText(sql`latest.opened_at`)} as opened_at,
           latest.source_category_label as item_label,
           (select ${organizationLabelSql(sql`purchaser.organization_id`)}
              from core.auction_organization purchaser
             where purchaser.auction_revision_id = latest.auction_revision_id and purchaser.role = ${PURCHASER_ROLE}
             limit 1) as organization_label
    ${latestRevisions(auctionAttemptIds)}`;
}

function valueOrderBusinessesQuery(registeredBusinessIds: readonly bigint[]): SQL {
  return sql`
    select registration.registered_business_id::text as registered_business_id, registration.business_number,
           party.supplier_party_id::text as supplier_party_id, party.supplier_party_count,
           case when party.supplier_party_count = 1 then ${supplierPartyLabelSql(sql`party.supplier_party_id`)} end as label
      from app.registered_business registration
      left join lateral ${supplierPartyOf(sql`registration.business_number`)} party on true
     where registration.registered_business_id = any(${ids(registeredBusinessIds)})`;
}

/** 공고 전체와 업체 전체를 곱하지 않고 배정이 있는 (공고, 업체) 짝만 명단에서 읽는다. 짝이 없는 공고도 회차 사실 한 줄은 낸다. */
function valueOrderRoundsQuery(roundRows: SQL, input: RoundsInput): SQL {
  const attempts = ids(input.auctionAttemptIds);
  const selected = sql`(select * from ${roundRows} chosen where chosen.auction_attempt_id = any(${attempts})) summary`;
  const lowest = (condition: SQL) => lowestBidAmount(sql`bid`, condition);
  const usable = usableRate(sql`bid`);
  const valid = sql`${usable} and bid.bid_rate >= rounds.floor_rate`;
  return sql`
    with ${latestSoloBidCte(sql`select unnest(${attempts})`)},
    ${ledgerRoundsCte(selected, input, sql`left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = summary.auction_attempt_id`)},
    asked as (
      select * from unnest(${ids(input.pairs.map((pair) => pair.auctionAttemptId))}, ${ids(input.pairs.map((pair) => pair.supplierPartyId))})
                 as pair(auction_attempt_id, supplier_party_id)
    ), own as (
      select rounds.auction_attempt_id, bid.supplier_party_id, count(*)::integer as bid_count,
             min(bid.bid_rate) filter (where ${usable}) as lowest_rate, min(bid.bid_rate) filter (where ${valid}) as lowest_valid_rate,
             ${lowest(usable)} as lowest_amount, ${lowest(valid)} as lowest_valid_amount
        from rounds
        join asked on asked.auction_attempt_id = rounds.auction_attempt_id
        join core.bid_submission bid
          on bid.auction_revision_id = rounds.auction_revision_id
         and bid.opened_at = rounds.opened_at
         and bid.supplier_party_id = asked.supplier_party_id
       group by rounds.auction_attempt_id, bid.supplier_party_id
    )
    select rounds.auction_attempt_id, rounds.opened_at, rounds.organization_id, rounds.organization_label, rounds.display_bid_no, rounds.title,
           rounds.base_amount::text as base_amount,
           -- 예정가격 0은 금액이 아니라 모름이다(domain-and-data).
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency, rounds.floor_rate::text as floor_rate,
           -- 줄 수 0은 "아무도 넣지 않았다"가 아니라 명단을 아직 받지 못한 개정본이다(ADR 0041). 여기서 거르지 않으면 모든 사업장이 안 넣음이 된다.
           (rounds.roster_observed and rounds.bidder_count > 0) as roster_observed,
           revision.source_status is not distinct from ${FAILED_STATUS_NAME}::text as source_failed, rounds.bidder_count, rounds.lowest_valid_rate::text as lowest_valid_rate,
           rounds.lowest_valid_amount::text as lowest_valid_amount,
           rounds.valid_supplier_count, rounds.solo_bid_code, rounds.award_supplier_party_id, rounds.award_rate::text as award_rate,
           rounds.award_amount::text as award_amount,
           rounds.winner_party_id, rounds.winner_label,
           own.supplier_party_id::text as asked_supplier_party_id, coalesce(own.bid_count, 0) as own_bid_count,
           own.lowest_rate::text as own_lowest_rate, own.lowest_valid_rate::text as own_lowest_valid_rate,
           own.lowest_amount::text as own_lowest_amount, own.lowest_valid_amount::text as own_lowest_valid_amount
      from rounds
      join core.auction_revision revision on revision.auction_revision_id = rounds.auction_revision_id
      left join own on own.auction_attempt_id = rounds.auction_attempt_id
     order by rounds.auction_attempt_id, own.supplier_party_id`;
}

function lineOf(row: LineRow): ValueOrderLineRecord {
  return {
    workspaceId: bigintValue(row.workspace_id),
    registeredBusinessId: bigintValue(row.registered_business_id),
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    baseAmount: krw(canonicalDecimal(row.base_amount, 2)),
    sequence: row.assignment_sequence,
    // 고객에게 보인 %와 같은 식으로 하한율과 배수에서 다시 만든다. 금액은 저장한 값이다.
    rate: positionBaseRelativeRate(bidRate(canonicalDecimal(row.floor_rate, 3)), multipleText(row.multiple_ten_thousandths)),
    amount: krw(canonicalDecimal(row.amount, 2)),
    expected: row.expected_win_ratio === null ? null : storedWinRatio(row.expected_win_ratio),
    firstExpected: row.first_expected_win_ratio === null ? null : storedWinRatio(row.first_expected_win_ratio),
    expectedRoundCount: row.expected_round_count,
    ruleVersion: row.rule_version,
    assignedAt: Temporal.Instant.from(row.assigned_at),
  };
}

function businessOf(row: BusinessRow): ValueOrderBusinessRecord {
  const partyCount = Number(row.supplier_party_count);
  return {
    registeredBusinessId: bigintValue(row.registered_business_id),
    businessNumber: row.business_number,
    supplier: partyCount > 1
      ? { kind: "conflict" }
      : row.supplier_party_id === null
        ? { kind: "unobserved" }
        : { kind: "linked", supplierPartyId: bigintValue(row.supplier_party_id), label: observedLabel(row.label) },
  };
}

function bidOf(row: RoundRow): readonly (readonly [bigint, ValueOrderBidRecord])[] {
  if (row.asked_supplier_party_id === null) return [];
  return [[bigintValue(row.asked_supplier_party_id), {
    bidCount: Number(row.own_bid_count),
    lowestRate: observedBidRateValue(row.own_lowest_rate),
    lowestValidRate: observedBidRateValue(row.own_lowest_valid_rate),
    lowestAmount: moneyValue(row.own_lowest_amount, row.currency, false),
    lowestValidAmount: moneyValue(row.own_lowest_valid_amount, row.currency, false),
  }]];
}
