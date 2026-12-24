/**
 * @module 책임: 업체 상세·업체 찾기 읽기 port를 업체 회차 SQL로 구현하고 행·JSON을 application record로 옮긴다(#936).
 */
import { sql, type SQL } from "drizzle-orm";

import { instantOf } from "../../../account/infrastructure/drizzle/account-sql";
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type {
  FirmBidRecord,
  FirmBidResult,
  FirmBidsPageInput,
  FirmBidsPageRead,
  FirmBundleRecord,
  FirmDetailReader,
  FirmHeadFacts,
  FirmOpenedRange,
  FirmOrganizationRecord,
  FirmProfileFacts,
  FirmReadScope,
  FirmSearchInput,
  FirmSearchRead,
} from "../../application/firm-detail-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { kstMonth } from "../../domain/kst-month";
import type { FirmRoundBasis, FirmRoundSource } from "../../shared/firm-round/application/firm-round-source";
import { readFirmRoundBasis } from "../../shared/firm-round/infrastructure/drizzle/firm-round-source-reader";
import type { AuctionReadDatabase } from "./drizzle-auction-reader";
import { ELIGIBILITY_ROUND } from "./drizzle-award-points-reader";
import { readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import {
  awardMethodReferenceQuery,
  firmBidsQuery,
  firmBundlesQuery,
  firmHeadFactsQuery,
  firmMainAreasQuery,
  firmProfileFactsQuery,
  firmSearchQuery,
} from "./firm-detail-queries";
import { supplierPartyLabelSql } from "./organization-label-sql";
import { baseRelativeBidRateValue, bidRateValue, bigintValue, codeReferenceRecord, observedLabel } from "./postgres-row-values";

type CodeJson = Readonly<{ code_value_id: string; code: string; scheme: string; label: string | null }> | null;
type OrganizationJson = Readonly<{ organization_id: string; type: string; name: string | null }> | null;
type Count = number | string;

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

const count = (value: Count | null): number => value === null ? 0 : Number(value);

function codeOf(json: CodeJson): CodeReferenceRecord | null {
  return json === null ? null : codeReferenceRecord(json.code_value_id, json.code, json.scheme, json.label);
}

function organizationOf(json: OrganizationJson): FirmOrganizationRecord {
  // 업체 회차 mart의 기관 id는 빌더가 core에서 읽어 온 값이라 기관이 없을 수 없다. 없으면 mart와 core가 갈라진 결함이다.
  if (json === null) throw new TypeError("Firm round entry points to a missing organization");
  return { organizationId: bigintValue(json.organization_id), name: observedLabel(json.name), type: json.type };
}

const RESULTS: ReadonlySet<string> = new Set(["awarded", "above-floor", "below-floor", "not-awarded", "unknown"]);

function resultOf(value: string): FirmBidResult {
  if (!RESULTS.has(value)) throw new TypeError(`Firm round entry result is unknown: ${value}`);
  return value as FirmBidResult;
}

type FactsRow = Readonly<{
  auction_count: Count;
  awarded: Count;
  above_floor: Count;
  below_floor: Count;
  not_awarded: Count;
  unknown: Count;
  won_median: string | null;
  won_sample: Count;
  participant_median: Count | null;
  participant_sample: Count;
  months: readonly Readonly<{ month: string; auction_count: number; won_count: number }>[] | null;
  item_sample: Count;
  items: readonly Readonly<{ item: CodeJson; auction_count: number }>[] | null;
  top_organizations: readonly Readonly<{ organization: OrganizationJson; auction_count: number; won_count: number; last_opened_at: string }>[] | null;
  top_winners: readonly Readonly<{
    supplier_party_id: string;
    name: string | null;
    auction_count: number;
    awarded_median: string | null;
    awarded_sample: number;
    awarded_latest: readonly string[];
  }>[] | null;
}>;

type BidRow = Readonly<{
  total_count: Count;
  anchor_found: Count;
  auction_attempt_id: string | null;
  opened_at: string | null;
  organization: OrganizationJson;
  award_method: CodeJson;
  floor_rate: string | null;
  item: CodeJson;
  roster_size: Count;
  submission_count: Count;
  bid_rate: string | null;
  day_floor_bid_rate: string | null;
  awarded_bid_rate: string | null;
  result: string;
  winner_id: string | null;
  winner_name: string | null;
}>;

type SearchRow = Readonly<{
  total_count: Count;
  same_name_count: Count;
  anchor_found: Count;
  supplier_party_id: string | null;
  name: string | null;
  same_name: boolean | null;
  last_bid_at: string | null;
  auction_count: Count | null;
  won_count: Count | null;
  top_organization: OrganizationJson;
}>;

function bidOf(row: BidRow & { readonly auction_attempt_id: string; readonly opened_at: string }): FirmBidRecord {
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    openedAt: instantOf(row.opened_at),
    organization: organizationOf(row.organization),
    awardMethod: codeOf(row.award_method),
    floorRate: bidRateValue(row.floor_rate),
    item: codeOf(row.item),
    rosterSize: count(row.roster_size),
    submissionCount: count(row.submission_count),
    bidRate: baseRelativeBidRateValue(row.bid_rate),
    dayFloorBidRate: baseRelativeBidRateValue(row.day_floor_bid_rate),
    awardedBidRate: baseRelativeBidRateValue(row.awarded_bid_rate),
    result: resultOf(row.result),
    winner: row.winner_id === null ? null : { supplierPartyId: bigintValue(row.winner_id), name: observedLabel(row.winner_name) },
  };
}

export class DrizzleFirmDetailReader implements FirmDetailReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async readHead(supplierPartyId: bigint): Promise<{ readonly supplierPartyId: bigint; readonly name: string | null } | null> {
    const [row] = await rowsOf<{ supplier_party_id: string; name: string | null }>(this.database, sql`
      select party.supplier_party_id::text as supplier_party_id, ${supplierPartyLabelSql(sql`party.supplier_party_id`)} as name
        from core.supplier_party party
       where party.supplier_party_id = ${supplierPartyId}`);
    return row === undefined ? null : { supplierPartyId: bigintValue(row.supplier_party_id), name: observedLabel(row.name) };
  }

  readRoundBasis(): Promise<FirmRoundBasis | null> {
    return readFirmRoundBasis(this.database);
  }

  readMainAreaLineage(): Promise<MartBuildLineage | null> {
    return readActiveMartBuildLineage(this.database, ELIGIBILITY_ROUND);
  }

  async readHeadFacts(input: { readonly rounds: FirmRoundSource; readonly supplierPartyId: bigint }): Promise<FirmHeadFacts> {
    const [row] = await rowsOf<{ last_bid_at: string | null; names: readonly { name: string; last_seen_at: string }[] | null }>(
      this.database,
      firmHeadFactsQuery(input.rounds, input.supplierPartyId),
    );
    return {
      previousNames: (row?.names ?? []).map((name) => ({ name: name.name, lastSeenAt: instantOf(name.last_seen_at) })),
      lastBidAt: row?.last_bid_at == null ? null : instantOf(row.last_bid_at),
    };
  }

  async readMainAreas(input: Parameters<FirmDetailReader["readMainAreas"]>[0]): Promise<ReadonlyMap<bigint, CodeReferenceRecord>> {
    if (input.supplierPartyIds.length === 0) return new Map();
    const rows = await rowsOf<{ supplier_party_id: string; area: CodeJson }>(this.database, firmMainAreasQuery(input));
    return new Map(rows.flatMap((row) => {
      const area = codeOf(row.area);
      return area === null ? [] : [[bigintValue(row.supplier_party_id), area] as const];
    }));
  }

  async readBundles(input: {
    readonly rounds: FirmRoundSource;
    readonly supplierPartyId: bigint;
    readonly range: FirmOpenedRange;
    readonly limit: number;
  }): Promise<readonly FirmBundleRecord[]> {
    const rows = await rowsOf<{ award_method: CodeJson; floor_rate: string | null; auction_count: Count }>(
      this.database,
      firmBundlesQuery(input.rounds, input.supplierPartyId, input.range, input.limit),
    );
    return rows.map((row) => ({ awardMethod: codeOf(row.award_method), floorRate: bidRateValue(row.floor_rate), auctionCount: count(row.auction_count) }));
  }

  async readAwardMethod(codeValueId: bigint): Promise<CodeReferenceRecord | null> {
    const [row] = await rowsOf<{ reference: CodeJson }>(this.database, awardMethodReferenceQuery(codeValueId));
    return row === undefined ? null : codeOf(row.reference);
  }

  async readProfileFacts(input: FirmReadScope & { readonly itemsFrom: { toString(): string }; readonly topLimit: number }): Promise<FirmProfileFacts> {
    const [row] = await rowsOf<FactsRow>(this.database, firmProfileFactsQuery(input, input.itemsFrom.toString(), input.topLimit));
    if (row === undefined) throw new TypeError("Firm profile facts query returned no row");
    return {
      auctionCount: count(row.auction_count),
      results: {
        awarded: count(row.awarded),
        aboveFloor: count(row.above_floor),
        belowFloor: count(row.below_floor),
        notAwarded: count(row.not_awarded),
        unknown: count(row.unknown),
      },
      wonBidRateMedian: baseRelativeBidRateValue(row.won_median),
      wonBidRateSampleCount: count(row.won_sample),
      participantMedian: row.participant_median === null ? null : count(row.participant_median),
      participantSampleCount: count(row.participant_sample),
      months: (row.months ?? []).map((month) => ({ month: kstMonth(month.month), auctionCount: month.auction_count, wonCount: month.won_count })),
      items: (row.items ?? []).map((item) => ({ item: codeOf(item.item), auctionCount: item.auction_count })),
      itemSampleCount: count(row.item_sample),
      topOrganizations: (row.top_organizations ?? []).map((top) => ({
        organization: organizationOf(top.organization),
        auctionCount: top.auction_count,
        wonCount: top.won_count,
        lastOpenedAt: instantOf(top.last_opened_at),
      })),
      topWinners: (row.top_winners ?? []).map((top) => ({
        supplierPartyId: bigintValue(top.supplier_party_id),
        name: observedLabel(top.name),
        auctionCount: top.auction_count,
        awardedBidRateMedian: baseRelativeBidRateValue(top.awarded_median),
        awardedBidRateSampleCount: top.awarded_sample,
        // SQL이 null 값을 걸렀다. 여기서 null이 나오면 mart 값이 기초금액 대비 비율 꼴을 어긴 결함이다.
        latestAwardedBidRates: top.awarded_latest.map((rate) => {
          const value = baseRelativeBidRateValue(rate);
          if (value === null) throw new TypeError("Firm winner latest awarded bid rate is empty");
          return value;
        }),
      })),
    };
  }

  async readBids(input: FirmBidsPageInput): Promise<FirmBidsPageRead> {
    const rows = await rowsOf<BidRow>(this.database, firmBidsQuery(input));
    const first = rows[0];
    if (first === undefined) throw new TypeError("Firm bids query returned no row");
    if (input.afterAuctionAttemptId !== null && count(first.anchor_found) === 0) return { kind: "cursor-missing" };
    return {
      kind: "page",
      rows: rows.flatMap((row) => row.auction_attempt_id === null || row.opened_at === null
        ? []
        : [bidOf({ ...row, auction_attempt_id: row.auction_attempt_id, opened_at: row.opened_at })]),
      totalCount: count(first.total_count),
    };
  }

  async search(input: FirmSearchInput): Promise<FirmSearchRead> {
    const rows = await rowsOf<SearchRow>(this.database, firmSearchQuery(input));
    const first = rows[0];
    if (first === undefined) throw new TypeError("Firm search query returned no row");
    if (count(first.anchor_found) === 0) return { kind: "cursor-missing" };
    return {
      kind: "page",
      rows: rows.flatMap((row) => row.supplier_party_id === null || row.name === null ? [] : [{
        supplierPartyId: bigintValue(row.supplier_party_id),
        name: row.name,
        sameName: row.same_name === true,
        lastBidAt: row.last_bid_at === null ? null : instantOf(row.last_bid_at),
        recentAuctionCount: count(row.auction_count),
        recentWonCount: count(row.won_count),
        topOrganization: row.top_organization === null ? null : organizationOf(row.top_organization),
      }]),
      sameNameCount: count(first.same_name_count),
      totalCount: count(first.total_count),
    };
  }
}
