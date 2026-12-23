/**
 * @module 책임: 개찰 하루 port를 활성 회차 요약 계보·시도별 수·공고 줄·지역 코드의 네 문장으로 구현하고 행을 도메인 값으로 옮긴다.
 *
 * 매핑은 좁히기만 한다. 금액·비율·시각이 계약 밖이면 추측해 메우지 않고 던져 503이 되게 한다(AGENTS 3).
 */
import type { Temporal } from "@eatbid/domain";

import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import type { CodeReferenceRecord } from "../../../application/auction-reader";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { awardDecisionOf, readCodeReferences, rowsOf, soloBidOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { postgresInstant, type AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bidRateValue, bigintValue, moneyValue, observedBidRateValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import type { OpeningDayFactsRecord, OpeningDayReader, OpeningDayRoundRecord, OpeningDaySidoRecord } from "../../application/opening-day-reader";
import { submittedAmountDeltas } from "../../application/submitted-amount-deltas";
import { openingDayRoundsQuery, openingDaySidosQuery } from "./opening-day-query";

type DatabaseId = string | bigint;

type SidoRow = Readonly<{ sido_id: DatabaseId | null; count: number; shape_keys: readonly string[] }>;

type RoundRow = Readonly<{
  auction_attempt_id: DatabaseId;
  auction_revision_id: DatabaseId;
  opened_at: Parameters<typeof postgresInstant>[0];
  organization_id: DatabaseId;
  organization_label: string | null;
  display_bid_no: string | null;
  title: string | null;
  item_label: string | null;
  region_sido_code_value_id: DatabaseId | null;
  region_sigungu_code_value_id: DatabaseId | null;
  base_amount: string;
  planned_amount: string | null;
  currency: string;
  floor_rate: string | null;
  source_failed: boolean;
  roster_observed: boolean;
  bidder_count: number;
  submitted_amount_deltas: string;
  below_floor_count: number | null;
  lowest_valid_rate: string | null;
  valid_supplier_count: number;
  solo_bid_code: string | null;
  award_supplier_party_id: DatabaseId | null;
  award_rate: string | null;
  award_name: string | null;
  award_submitted_amount: string | null;
}>;

const optionalId = (value: DatabaseId | null): bigint | null => value === null ? null : bigintValue(value);

export class DrizzleOpeningDayReader implements OpeningDayReader {
  async find(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly sidoCodeValueId: bigint | null; readonly asOf: Temporal.Instant },
  ): Promise<OpeningDayFactsRecord> {
    // build를 한 번 정해 계보와 줄이 같은 build를 말하게 한다.
    const lineage = await readActiveMartBuildLineage(transactionDatabase(snapshot) as AuctionReadDatabase, ORG_ROUND_SUMMARY);
    if (lineage === null) return { lineage, sidos: [], unknownRegionCount: 0, rounds: [], regions: [] };
    const day = { openedFrom: input.openedFrom, openedBefore: input.openedBefore, buildId: lineage.buildId };
    const sidoRows = await rowsOf<SidoRow>(snapshot, openingDaySidosQuery({ ...day, asOf: input.asOf }));
    const rounds = (await rowsOf<RoundRow>(snapshot, openingDayRoundsQuery({ ...day, sidoCodeValueId: input.sidoCodeValueId }))).map(roundOf);
    const regionIds = new Set(rounds.flatMap((round) => [round.sidoCodeValueId, round.sigunguCodeValueId]).filter((id) => id !== null));
    const sidoIds = sidoRows.flatMap((row) => row.sido_id === null ? [] : [bigintValue(row.sido_id)]);
    const references = await readCodeReferences(snapshot, [...new Set([...sidoIds, ...regionIds])]);
    return {
      lineage,
      sidos: sidoRows.flatMap((row) => row.sido_id === null ? [] : [sidoOf(row, bigintValue(row.sido_id), references)]),
      unknownRegionCount: sidoRows.find((row) => row.sido_id === null)?.count ?? 0,
      rounds,
      regions: [...regionIds].map((id) => referenceOf(id, references)),
    };
  }
}

/** 회차 요약의 지역 id는 코드 표의 외래 키라 코드가 늘 있다. 없으면 원장이 깨진 것이라 이름 없는 지역으로 메우지 않는다. */
function referenceOf(codeValueId: bigint, references: ReadonlyMap<bigint, CodeReferenceRecord>): CodeReferenceRecord {
  const reference = references.get(codeValueId);
  if (reference === undefined) throw new TypeError("Opening day region code is missing");
  return reference;
}

function sidoOf(row: SidoRow, codeValueId: bigint, references: ReadonlyMap<bigint, CodeReferenceRecord>): OpeningDaySidoRecord {
  return { sido: referenceOf(codeValueId, references), shapeKeys: row.shape_keys, count: row.count };
}

function roundOf(row: RoundRow): OpeningDayRoundRecord {
  const scheduledOpeningAt = postgresInstant(row.opened_at);
  if (scheduledOpeningAt === null) throw new TypeError("Opening day round has no scheduled opening");
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    auctionRevisionId: bigintValue(row.auction_revision_id),
    scheduledOpeningAt,
    organizationId: bigintValue(row.organization_id),
    organizationLabel: observedLabel(row.organization_label),
    displayBidNo: observedLabel(row.display_bid_no),
    title: observedLabel(row.title),
    itemLabel: observedLabel(row.item_label),
    sidoCodeValueId: optionalId(row.region_sido_code_value_id),
    sigunguCodeValueId: optionalId(row.region_sigungu_code_value_id),
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    floorRate: bidRateValue(row.floor_rate),
    rosterObserved: row.roster_observed,
    sourceFailed: row.source_failed,
    bidderCount: row.bidder_count,
    submittedAmountDeltas: submittedAmountDeltas(row.submitted_amount_deltas),
    belowFloorCount: row.below_floor_count,
    lowestValidRate: observedBidRateValue(row.lowest_valid_rate),
    validSupplierCount: row.valid_supplier_count,
    soloBid: soloBidOf(row.solo_bid_code),
    awardDecision: awardDecisionOf(row),
    award: row.award_supplier_party_id === null ? null : {
      supplierPartyId: bigintValue(row.award_supplier_party_id),
      name: observedLabel(row.award_name),
      submittedAmount: moneyValue(row.award_submitted_amount, row.currency, false),
    },
  };
}
