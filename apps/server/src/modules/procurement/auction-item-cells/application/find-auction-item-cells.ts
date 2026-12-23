/**
 * @module 책임: 공고 하나의 비교 층(#499)을 조립한다 — 학교 층(그 구매기관의 직전 12달 공고)과, 기준 달 직전 석 달·같은 하한율·고른
 * 참가제한지역의 개찰 공고를 품목 원자 집합으로 나눈 칸·지역 층의 공고 수·기초금액·참여 가운데 값, 이 공고와 같은 칸 표시, 표본이 적은
 * 묶음의 가운데 값 숨김.
 *
 * 층은 학교 → 칸 → 지역 순서로 넓어지고 층마다 표본 수와 기간을 싣는다(AGENTS 7). 기관 유형·금액 규모로 "닮은 학교"를 묶지 않는다(AGENTS 5).
 *
 * 칸은 값 권리(시장 자리·이용권)와 무관한 분석 묶음이다(ADR 0071·0072와 다름). 값을 고르는 재료가 아니라 공고 상세의 비교 재료다.
 */
import { Effect } from "effect";
import type { BidRate, Clock, Temporal } from "@eatbid/domain";

import { kstDate, kstDayAfter, kstDayStart, type KstDate } from "../../domain/kst-day";
import { kstMonthFirstDayText, kstMonthLastDayText, kstMonthOf, shiftKstMonth } from "../../domain/kst-month";
import type { AuctionId } from "../../domain/auction-id";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { AuctionNotFound } from "../../application/find-auction";
import type {
  ItemCellAnchorRecord,
  ItemCellCountsRecord,
  ItemCellReader,
  ItemCellRecord,
  ItemSetRecord,
} from "./item-cell-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";

/**
 * 공고가 이보다 적은 칸은 가운데 값을 내지 않는다. 공고 몇 건의 중간값을 그 칸의 규모처럼 보이지 않게 하려는 화면 판단 문턱이며, 기록
 * 적은 업체 연구의 "시장 칸 5건 미만이면 지역으로 넓힌다" 정의를 빌렸다(검증한 문턱은 아니다, #502).
 */
export const MIN_ROUNDS_FOR_MEDIANS = 5;

/** 기준 달 직전 몇 달을 보는가. 성적·근거 줄과 같은 석 달이다(#499 정의). */
const LOOKBACK_MONTHS = 3;
/** 학교 층은 직전 12달이다. 학교 한 곳은 석 달에 공고가 몇 건 안 돼 석 달로는 거의 늘 "적음"이 된다. */
const ORGANIZATION_LOOKBACK_MONTHS = 12;

export interface FindAuctionItemCellsInput {
  readonly auctionId: AuctionId;
  /** 고른 참가제한지역 code value id다. null이면 공고의 첫 지역이다. */
  readonly areaCodeValueId: bigint | null;
}

export interface ItemCellView extends ItemCellCountsRecord {
  readonly items: ItemSetRecord;
  readonly matchesAuction: boolean;
}

export type AuctionItemCellsOutcome =
  | {
    readonly kind: "cells";
    readonly area: EligibilityAreaRecord;
    readonly areas: readonly EligibilityAreaRecord[];
    readonly floorRate: BidRate;
    readonly period: KstPeriod;
    readonly auctionItems: ItemSetRecord | null;
    readonly cells: readonly ItemCellView[];
    readonly areaTotal: ItemCellCountsRecord;
    readonly unknownItemRoundCount: number;
  }
  | { readonly kind: "area-unobserved" }
  | { readonly kind: "floor-rate-unobserved" };

export interface KstPeriod {
  readonly from: KstDate;
  readonly to: KstDate;
}

/** 학교 층이다. 창 안 공고가 0건이어도 층을 지우지 않고 0건과, 이 공고 앞의 전체 공고 수(0이면 첫 공고)를 싣는다. */
export interface OrganizationLayer {
  readonly period: KstPeriod;
  readonly counts: ItemCellCountsRecord;
  readonly priorRoundCount: number;
}

export interface AuctionItemCellsResult {
  readonly outcome: AuctionItemCellsOutcome;
  /** 구매기관을 모르면 null이다. 칸 층과 따로 서므로 지역·하한율을 몰라도 학교 층은 있다. */
  readonly organization: OrganizationLayer | null;
  readonly lineage: MartBuildLineage | null;
}

/** 고른 지역이 이 공고의 참가제한지역이 아니다. 다른 지역을 이 공고의 비교 칸처럼 보이게 두지 않는다. */
export class ItemCellAreaNotOnAuction extends Error {
  constructor(readonly areaCodeValueId: bigint) {
    super(`Eligibility area ${areaCodeValueId.toString()} is not on the auction`);
    this.name = "ItemCellAreaNotOnAuction";
  }
}

function read<Value>(task: () => Promise<Value>): Effect.Effect<Value, ProcurementDependencyUnavailable, never> {
  return Effect.tryPromise({ try: task, catch: (cause) => new ProcurementDependencyUnavailable(cause) });
}

function sameItems(left: ItemSetRecord, right: ItemSetRecord | null): boolean {
  if (right === null || left.kind !== right.kind) return false;
  if (left.kind === "no-item-restriction" || right.kind === "no-item-restriction") return true;
  return left.codeValueIds.length === right.codeValueIds.length
    && left.codeValueIds.every((id, index) => id === right.codeValueIds[index]);
}

/** 표본이 적으면 가운데 값 둘을 지운다. 공고 수는 남긴다 — 칸이 있다는 사실은 숨기지 않는다. */
function guarded<Counts extends ItemCellCountsRecord>(counts: Counts): Counts {
  if (counts.roundCount >= MIN_ROUNDS_FOR_MEDIANS) return counts;
  return { ...counts, medianBaseAmount: null, medianBidderCount: null };
}

function compareIds(left: readonly bigint[], right: readonly bigint[]): number {
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    if (left[index]! !== right[index]!) return left[index]! < right[index]! ? -1 : 1;
  }
  return left.length - right.length;
}

/** 이 공고 칸이 먼저, 다음은 공고 많은 순이다. 같으면 원자 id 순으로 정해 응답 순서가 흔들리지 않게 한다. */
function cellOrder(left: ItemCellView, right: ItemCellView): number {
  if (left.matchesAuction !== right.matchesAuction) return left.matchesAuction ? -1 : 1;
  if (left.roundCount !== right.roundCount) return right.roundCount - left.roundCount;
  const leftIds = left.items.kind === "items" ? left.items.codeValueIds : [];
  const rightIds = right.items.kind === "items" ? right.items.codeValueIds : [];
  return compareIds(leftIds, rightIds);
}

function lookback(reference: ReturnType<typeof kstMonthOf>, months: number): KstPeriod {
  return {
    from: kstDate(kstMonthFirstDayText(shiftKstMonth(reference, -months))),
    to: kstDate(kstMonthLastDayText(shiftKstMonth(reference, -1))),
  };
}

type Failure = AuctionNotFound | ItemCellAreaNotOnAuction | ProcurementDependencyUnavailable;

export class FindAuctionItemCells {
  constructor(private readonly reader: ItemCellReader, private readonly clock: Clock) {}

  execute(input: FindAuctionItemCellsInput): Effect.Effect<AuctionItemCellsResult, Failure, never> {
    return read(() => Promise.all([this.reader.findAnchor(input.auctionId), this.reader.activeLineage()])).pipe(
      Effect.flatMap(([anchor, lineage]): Effect.Effect<AuctionItemCellsResult, Failure, never> => {
        if (anchor === null) return Effect.fail(new AuctionNotFound(input.auctionId));
        // 기준 달은 공고의 개찰 달이다. 요청 시각의 달로 두면 같은 공고를 다음 달에 열 때 층이 바뀐다.
        const openedAt = anchor.openedAt ?? this.clock.now();
        const reference = kstMonthOf(openedAt);
        return Effect.all([
          this.organizationLayer(anchor, reference, openedAt),
          this.cellsOutcome(anchor, reference, input),
        ]).pipe(
          Effect.map(([organization, outcome]) => ({ outcome, organization, lineage })),
        );
      }),
    );
  }

  private organizationLayer(
    anchor: ItemCellAnchorRecord,
    reference: ReturnType<typeof kstMonthOf>,
    openedAt: Temporal.Instant,
  ): Effect.Effect<OrganizationLayer | null, ProcurementDependencyUnavailable, never> {
    const organizationId = anchor.organizationId;
    if (organizationId === null) return Effect.succeed(null);
    const period = lookback(reference, ORGANIZATION_LOOKBACK_MONTHS);
    return read(() => this.reader.tallyOrganization({
      organizationId,
      from: kstDayStart(period.from),
      before: kstDayAfter(period.to),
      earlierThan: openedAt,
    })).pipe(Effect.map(({ priorRoundCount, ...counts }) => ({ period, counts: guarded(counts), priorRoundCount })));
  }

  private cellsOutcome(
    anchor: ItemCellAnchorRecord,
    reference: ReturnType<typeof kstMonthOf>,
    input: FindAuctionItemCellsInput,
  ): Effect.Effect<AuctionItemCellsOutcome, ItemCellAreaNotOnAuction | ProcurementDependencyUnavailable, never> {
    if (anchor.areas.length === 0) return Effect.succeed({ kind: "area-unobserved" });
    const floorRate = anchor.floorRate;
    if (floorRate === null) return Effect.succeed({ kind: "floor-rate-unobserved" });
    const area = input.areaCodeValueId === null
      ? anchor.areas[0]!
      : anchor.areas.find((candidate) => candidate.codeValueId === input.areaCodeValueId);
    if (area === undefined) return Effect.fail(new ItemCellAreaNotOnAuction(input.areaCodeValueId!));
    const period = lookback(reference, LOOKBACK_MONTHS);
    return read(() => this.reader.tally({
      from: kstDayStart(period.from),
      before: kstDayAfter(period.to),
      floorRate,
      areaCodeValueId: area.codeValueId,
    })).pipe(Effect.map((tally): AuctionItemCellsOutcome => ({
      kind: "cells",
      area,
      areas: anchor.areas,
      floorRate,
      period,
      auctionItems: anchor.items,
      cells: tally.cells
        .map((cell: ItemCellRecord): ItemCellView => guarded({ ...cell, matchesAuction: sameItems(cell.items, anchor.items) }))
        .sort(cellOrder),
      areaTotal: guarded(tally.total),
      unknownItemRoundCount: tally.unknownItemRoundCount,
    })));
  }
}
