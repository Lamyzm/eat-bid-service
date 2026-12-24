/**
 * @module 책임: 업체 상세 use case 둘 — 머리·요약, 넣은 공고 한 쪽 — 이 같은 이용권 판정·같은 창 규칙·같은 기본 묶음 규칙을 쓰게 한다
 * (#936, ADR 0099 결정 5·6).
 */
import { firmItemsObservedFromMonth } from "@eatbid/contracts";
import type { BidRate, Clock, Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import { kstMonth, kstMonthsBetween, kstMonthStart, type KstMonth } from "../domain/kst-month";
import type { CodeReferenceRecord } from "./auction-reader";
import type {
  FirmBidRecord,
  FirmBundleRecord,
  FirmDetailReader,
  FirmHeadFacts,
  FirmOpenedRange,
  FirmProfileFacts,
} from "./firm-detail-reader";
import { attemptFirm, FirmCursorStale, FirmNotFound, FirmQueryInvalid, type FirmFailure, type FirmPassCheck, type Gated } from "./firm-failures";
import { ledgerOpenedRange, organizationLedgerWindow } from "./get-auction-ledger";
import type { MartBuildLineage } from "./mart-build-lineage";
import type { FirmRoundBasis } from "../shared/firm-round/application/firm-round-source";

/** 업체 상세가 다루는 기간이다. 업체 회차 mart가 담는 24달 안이다. */
export type FirmPeriod = "12m" | "24m";

const PERIOD_MONTHS: Readonly<Record<FirmPeriod, number>> = { "12m": 12, "24m": 24 };
/** 공개 계약의 상한과 같다(`maxFirmBundles`·`maxFirmTopRows`). */
const BUNDLE_LIMIT = 30;
const TOP_LIMIT = 5;
/** 주로 낸 지역의 판정 문턱이다(PDR-0027 결정 2). */
export const MAIN_AREA_MINIMUM_AUCTIONS = 5;
export const MAIN_AREA_MINIMUM_SHARE = 0.9;

export interface FirmWindowRecord {
  readonly asOf: Temporal.Instant;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
}

/** 실제로 센 범위다. null인 축은 거르지 않은 축이다. */
export interface FirmScopeRecord {
  readonly period: FirmPeriod;
  readonly awardMethod: CodeReferenceRecord | null;
  readonly floorRate: BidRate | null;
  readonly widened: boolean;
}

export interface FirmProfileRecord extends FirmWindowRecord {
  readonly head: { readonly supplierPartyId: bigint; readonly name: string | null; readonly mainArea: CodeReferenceRecord | null } & FirmHeadFacts;
  readonly scope: FirmScopeRecord;
  readonly bundles: readonly FirmBundleRecord[];
  readonly facts: FirmProfileFacts;
  readonly itemsObservedFrom: KstMonth;
  readonly basis: FirmRoundBasis | null;
  readonly mainAreaLineage: MartBuildLineage | null;
}

export interface FirmBidsRecord extends FirmWindowRecord {
  readonly scope: FirmScopeRecord;
  readonly rows: readonly FirmBidRecord[];
  readonly totalCount: number;
  readonly nextCursor: bigint | null;
  readonly basis: FirmRoundBasis | null;
}


export interface FirmScopeInput {
  readonly period: FirmPeriod | null;
  readonly awardMethodId: bigint | null;
  readonly floorRate: BidRate | null;
}

/** 기간의 창과 개찰 시각 범위다. 학교 상세 기관 장부와 같은 식(이번 KST 달 포함)이다. */
export function firmWindowOf(period: FirmPeriod, asOf: Temporal.Instant) {
  const window = organizationLedgerWindow(PERIOD_MONTHS[period], asOf);
  return { window, range: ledgerOpenedRange(window, asOf) satisfies FirmOpenedRange };
}

/**
 * 기본 묶음이다. 두 축이 모두 관측된 묶음 가운데 넣은 공고가 가장 많은 것이다 — 축이 null인 묶음을 고르면 "거르지 않음"과 뜻이 겹친다.
 * 그런 묶음이 없으면 거르지 않는다.
 */
export function mostEnteredAxes(bundles: readonly FirmBundleRecord[]): { readonly awardMethod: CodeReferenceRecord | null; readonly floorRate: BidRate | null } {
  const chosen = bundles.find((bundle) => bundle.awardMethod !== null && bundle.floorRate !== null);
  return chosen === undefined ? { awardMethod: null, floorRate: null } : { awardMethod: chosen.awardMethod, floorRate: chosen.floorRate };
}

/** 창의 모든 달을 오래된 달부터 채운다. 넣은 공고가 없는 달은 0이다. */
export function fillFirmMonths(
  window: FirmWindowRecord["window"],
  months: FirmProfileFacts["months"],
): FirmProfileFacts["months"] {
  const byMonth = new Map(months.map((row) => [row.month, row]));
  return kstMonthsBetween(window.fromMonth, window.throughMonth)
    .map((month) => byMonth.get(month) ?? { month, auctionCount: 0, wonCount: 0 });
}

const EMPTY_FACTS: FirmProfileFacts = {
  auctionCount: 0,
  results: { awarded: 0, aboveFloor: 0, belowFloor: 0, notAwarded: 0, unknown: 0 },
  wonBidRateMedian: null,
  wonBidRateSampleCount: 0,
  participantMedian: null,
  participantSampleCount: 0,
  months: [],
  items: [],
  itemSampleCount: 0,
  topOrganizations: [],
  topWinners: [],
};

/**
 * 업체 상세 둘이다. 요청당 시각을 한 번 읽어 창을 정한다(AGENTS 17). 계정 이용권이 없으면 아무것도 읽지 않고 `no-pass`다. 고객 배정은
 * 읽지도 싣지도 않는다(PDR-0027 결정 6).
 */
export class GetFirmDetail {
  constructor(
    private readonly reader: FirmDetailReader,
    private readonly pass: FirmPassCheck,
    private readonly clock: Clock,
  ) {}

  profile(input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly scope: FirmScopeInput;
    readonly mostEnteredByDefault: boolean;
  }): Effect.Effect<Gated<FirmProfileRecord>, FirmFailure> {
    return attemptFirm(async () => {
      if (!await this.pass.holdsPass(input.workspaceId)) return { kind: "no-pass" };
      const asOf = this.clock.now();
      const head = await this.reader.readHead(input.supplierPartyId);
      if (head === null) throw new FirmNotFound(input.supplierPartyId);
      const basis = await this.reader.readRoundBasis();
      const mainAreaLineage = await this.reader.readMainAreaLineage();
      const awardMethod = await this.awardMethodOf(input.scope.awardMethodId);

      let period = input.scope.period ?? "12m";
      let { window, range } = firmWindowOf(period, asOf);
      let bundles: readonly FirmBundleRecord[] = [];
      let widened = false;
      if (basis !== null) {
        const base = { rounds: basis.source, supplierPartyId: input.supplierPartyId, limit: BUNDLE_LIMIT };
        bundles = await this.reader.readBundles({ ...base, range });
        // 기간을 보내지 않았는데 12달에 넣은 공고가 없으면 2년으로 연다(06 §6.3).
        if (input.scope.period === null && bundles.length === 0) {
          period = "24m";
          ({ window, range } = firmWindowOf(period, asOf));
          bundles = await this.reader.readBundles({ ...base, range });
          widened = bundles.length > 0;
          if (!widened) {
            period = "12m";
            ({ window, range } = firmWindowOf(period, asOf));
          }
        }
      }
      const explicit = input.scope.awardMethodId !== null || input.scope.floorRate !== null;
      const axes = explicit
        ? { awardMethod, floorRate: input.scope.floorRate }
        : input.mostEnteredByDefault ? mostEnteredAxes(bundles) : { awardMethod: null, floorRate: null };
      const facts = basis === null ? EMPTY_FACTS : await this.reader.readProfileFacts({
        rounds: basis.source,
        supplierPartyId: input.supplierPartyId,
        range,
        awardMethodId: axes.awardMethod?.codeValueId ?? null,
        floorRate: axes.floorRate,
        itemsFrom: kstMonthStart(kstMonth(firmItemsObservedFromMonth)),
        topLimit: TOP_LIMIT,
      });
      const headFacts = basis === null
        ? { previousNames: [], lastBidAt: null }
        : await this.reader.readHeadFacts({ rounds: basis.source, supplierPartyId: input.supplierPartyId });
      const mainArea = basis === null || mainAreaLineage === null ? null : (await this.reader.readMainAreas({
        firmBuildId: basis.lineage.buildId,
        areaBuildId: mainAreaLineage.buildId,
        supplierPartyIds: [input.supplierPartyId],
        range,
        minimumAuctions: MAIN_AREA_MINIMUM_AUCTIONS,
        minimumShare: MAIN_AREA_MINIMUM_SHARE,
      })).get(input.supplierPartyId) ?? null;
      return {
        kind: "ready",
        value: {
          asOf,
          window,
          head: {
            ...head,
            mainArea,
            // 지금 이름과 같은 상호는 이전 이름이 아니다.
            previousNames: headFacts.previousNames.filter((previous) => previous.name !== head.name),
            lastBidAt: headFacts.lastBidAt,
          },
          scope: { period, awardMethod: axes.awardMethod, floorRate: axes.floorRate, widened },
          bundles,
          facts: { ...facts, months: fillFirmMonths(window, facts.months) },
          itemsObservedFrom: kstMonth(firmItemsObservedFromMonth),
          basis,
          mainAreaLineage,
        },
      };
    });
  }

  bids(input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly scope: FirmScopeInput & { readonly period: FirmPeriod };
    readonly awardedOnly: boolean;
    readonly organizationId: bigint | null;
    readonly cursor: { readonly auctionAttemptId: bigint; readonly buildId: bigint | null } | null;
    readonly limit: number;
  }): Effect.Effect<Gated<FirmBidsRecord>, FirmFailure> {
    return attemptFirm(async () => {
      if (!await this.pass.holdsPass(input.workspaceId)) return { kind: "no-pass" };
      if (input.cursor !== null && input.cursor.buildId === null) throw new FirmQueryInvalid("cursor-without-build");
      const asOf = this.clock.now();
      const head = await this.reader.readHead(input.supplierPartyId);
      if (head === null) throw new FirmNotFound(input.supplierPartyId);
      const awardMethod = await this.awardMethodOf(input.scope.awardMethodId);
      const basis = await this.reader.readRoundBasis();
      if (input.cursor !== null && basis?.lineage.buildId !== input.cursor.buildId) throw new FirmCursorStale();
      const { window, range } = firmWindowOf(input.scope.period, asOf);
      const scope: FirmScopeRecord = { period: input.scope.period, awardMethod, floorRate: input.scope.floorRate, widened: false };
      if (basis === null) return { kind: "ready", value: { asOf, window, scope, rows: [], totalCount: 0, nextCursor: null, basis } };
      const read = await this.reader.readBids({
        rounds: basis.source,
        supplierPartyId: input.supplierPartyId,
        range,
        awardMethodId: input.scope.awardMethodId,
        floorRate: input.scope.floorRate,
        awardedOnly: input.awardedOnly,
        organizationId: input.organizationId,
        afterAuctionAttemptId: input.cursor?.auctionAttemptId ?? null,
        // 한 줄 더 읽어 다음 쪽이 있는지 안다.
        limit: input.limit + 1,
      });
      // 같은 build 안에서도 그 뒤 수집이 커서의 공고를 취소하거나 결과를 고칠 수 있다(ADR 0140). 그때는 잘못된 요청이 아니라 처음부터 다시 읽을 때다.
      if (read.kind === "cursor-missing") throw basis.source.collected === null ? new FirmQueryInvalid("cursor-missing") : new FirmCursorStale();
      const rows = read.rows.slice(0, input.limit);
      const nextCursor = read.rows.length > input.limit ? rows.at(-1)?.auctionAttemptId ?? null : null;
      return { kind: "ready", value: { asOf, window, scope, rows, totalCount: read.totalCount, nextCursor, basis } };
    });
  }

  private async awardMethodOf(codeValueId: bigint | null): Promise<CodeReferenceRecord | null> {
    if (codeValueId === null) return null;
    const reference = await this.reader.readAwardMethod(codeValueId);
    if (reference === null) throw new FirmQueryInvalid("award-method-unknown");
    return reference;
  }
}
