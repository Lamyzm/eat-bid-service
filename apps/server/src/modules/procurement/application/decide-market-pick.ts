/**
 * @module 책임: 요청자 워크스페이스의 등록 사업자 시장(또는 운영자가 둘러보는 업체 하나의 시장)에서 이번 달 맞춤 배수(두 장·한 장·
 * 예비)를 한 번 고르고, 그 결정을 공고 하나의 금액으로 바꾸는 일을 소유한다.
 *
 * 공고 상세와 오늘 투찰이 같이 쓴다. 배수는 공고가 아니라 (시장의 업체 묶음, 하한율 90 시장, 현재 KST 달)의 함수라, 목록이 공고마다
 * 시장을 다시 읽으면 같은 답을 수백 번 계산하고 행마다 다른 시점을 볼 수 있다.
 */
import { Temporal, type BidRate, type Clock, type Money } from "@eatbid/domain";

import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { KST_TIME_ZONE, kstMonthFirstDayText, kstMonthOf, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { positionAmount, positionBaseRelativeRate } from "../domain/bid-position-rule";
import {
  marketPositionBids,
  pickMarketMultiples,
  spareMarketMultiples,
  type MarketPick,
  type MarketRound,
  type MarketPickNotApplicableReason,
  type MarketPickPosition,
  type MarketPickResult,
} from "../domain/market-position-pick";
import { MARKET_POSITION_PICK, type MarketPositionPickMethod } from "../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../domain/planned-ratio-distribution-table";
import type { FirmMarketRound, MarketRoundReader } from "./market-round-reader";
import type { ValueReads } from "../shared/value-reads/application/value-reads";

/** 예비 순위 수와 서로 떨어뜨릴 간격(0.0001 단위)이다. 화면이 1~5순위를 보이므로 두 장 뒤 셋이다(PDR-0008). */
const SPARE_COUNT = 3;
const SPARE_MINIMUM_GAP = 5;

/** 고르는 데 쓴 개찰 달 `[fromMonth, throughMonth]`와 금액을 쓰는 달이다. 요청한 달은 아직 끝나지 않아 창에 넣지 않는다. */
export interface MarketPickWindow {
  readonly fromMonth: KstMonth;
  readonly throughMonth: KstMonth;
  readonly currentMonth: KstMonth;
}

export type MarketPickDecision =
  | {
    readonly kind: "picked";
    readonly method: MarketPositionPickMethod;
    readonly window: MarketPickWindow;
    /** 사업자가 둘 이상이면 두 장, 하나면 한 장 배수다. */
    readonly pick: MarketPick;
    /** 한 곳만 넣는 공고의 배수다. 두 장의 1번은 2번이 덮는 구간을 전제로 고른 자리라 혼자일 때 최선이 아니다. */
    readonly single: MarketPick;
    readonly spares: readonly string[];
    readonly marketRounds: number;
    readonly linkedBusinesses: number;
  }
  | {
    readonly kind: "not-applicable";
    readonly method: MarketPositionPickMethod;
    readonly window: MarketPickWindow;
    readonly reasons: readonly MarketPickNotApplicableReason[];
    readonly marketRounds: number | null;
  };

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

/** 금액을 쓰는 달의 맞춤 창이다. 둘러보기가 업체의 지역을 고를 때도 같은 창을 써야 값과 공고가 같은 회차 위에 선다. */
export function marketPickWindowOf(currentMonth: KstMonth): MarketPickWindow {
  return {
    fromMonth: shiftKstMonth(currentMonth, -MARKET_POSITION_PICK.windowMonths),
    throughMonth: shiftKstMonth(currentMonth, -1),
    currentMonth,
  };
}

/** 창의 개찰 시각 범위 `[openedFrom, openedBefore)`다. 요청한 달은 아직 끝나지 않아 넣지 않는다. */
export function marketPickOpenedRange(window: MarketPickWindow): {
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
} {
  return { openedFrom: monthStart(window.fromMonth), openedBefore: monthStart(window.currentMonth) };
}

/**
 * 공고 전체로 값을 나누는 서버에서 업체 묶음의 맞춤을 감춘 결정이다(ADR 0147). 사업장이 하나인 계정은 이 맞춤이 곧 그 사업장의 값이라, 보이면 `값 받기`를 누르기
 * 전에 값이 새고 화면 장부에도 남는다. 이 까닭을 말할 자리가 공개 응답에 없어 자료를 읽지 못한 것으로 닫는다.
 */
export function withheldMarketPick(month: KstMonth): MarketPickDecision {
  return {
    kind: "not-applicable", method: MARKET_POSITION_PICK, window: marketPickWindowOf(month), reasons: ["market-data-unavailable"], marketRounds: null,
  };
}

/**
 * 시장을 이루는 업체 묶음이다. 기본은 요청자 워크스페이스의 등록 사업자이고, 운영자 둘러보기는 업체 하나다(#251). 학습 맞춤이 켜진
 * 워크스페이스의 다른 사업장은 학습 맞춤 업체를 뺀 업체 목록이다(ADR 0076 결정 6). 계산식을 따로 두지 않으려고 같은 결정에 입력만
 * 바꿔 넣는다 — 업체 하나면 등록 사업자가 하나인 워크스페이스와 같은 한 장을 고른다.
 */
export type MarketPickScope =
  | { readonly workspaceId: bigint; readonly supplierPartyId?: never; readonly supplierPartyIds?: never }
  | { readonly supplierPartyId: bigint; readonly workspaceId?: never; readonly supplierPartyIds?: never }
  | { readonly supplierPartyIds: readonly bigint[]; readonly workspaceId?: never; readonly supplierPartyId?: never };

/**
 * 등록 판정과 시장 조회를 한 읽기 스냅샷에서 한다. 둘이 다른 시점을 보면 방금 회수된 사업자의 시장으로 금액을 고를 수 있다.
 * 창의 양끝은 주입된 clock으로 정한다(AGENTS 17).
 */
export class DecideMarketPick {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly marketRounds: MarketRoundReader,
    private readonly clock: Clock,
    private readonly reads: ValueReads,
  ) {}

  /**
   * 실패는 던지지 않고 `market-data-unavailable` 결정으로 닫는다 — 맞춤 장애로 공고 목록까지 잃지 않게 한다. 그 업체 값이 이 맞춤이어야 하는
   * 칸은 전국 규칙으로 메우지 않고 읽지 못함으로 닫힌다(`businessValueFor`, #1308).
   *
   * 공고 하나만 볼 때는 그 공고의 하한율을 함께 넘긴다. 맞춤 밖 하한율이면 시장을 읽을 이유가 없어 읽지 않고 닫는다.
   * 목록은 하한율이 섞여 있으므로 넘기지 않고 한 번 읽는다.
   */
  async decide(input: MarketPickScope & {
    readonly floorRate?: BidRate | null;
    /**
     * 복기가 지난 달의 맞춤을 그 달 기준 창으로 다시 고르거나, 둘러보기가 지역을 고른 창과 같은 달로 고를 때 준다. 주지 않으면 지금
     * KST 달이다.
     */
    readonly month?: KstMonth;
  }): Promise<MarketPickDecision> {
    const method = MARKET_POSITION_PICK;
    const window = marketPickWindowOf(input.month ?? kstMonthOf(this.clock.now()));
    const closed = (reasons: readonly MarketPickNotApplicableReason[], marketRounds: number | null): MarketPickDecision =>
      ({ kind: "not-applicable", method, window, reasons, marketRounds });
    if (input.floorRate === null) return closed(["floor-rate-unobserved"], null);
    if (input.floorRate !== undefined && input.floorRate !== method.floorRate) {
      return closed(["floor-rate-outside-market-pick"], null);
    }
    const market = await this.reads.read("market", () => this.snapshot.run(async (snapshot) => {
      const supplierPartyIds = input.supplierPartyIds !== undefined
        ? input.supplierPartyIds
        : input.supplierPartyId === undefined
          ? await this.linkedParties(snapshot, input.workspaceId)
          : [input.supplierPartyId];
      if (supplierPartyIds.length === 0) return null;
      const rounds = await this.marketRounds.findRounds(snapshot, {
        supplierPartyIds,
        // 걸어가기 채점은 하한율 90 회차에서만 했다. 다른 하한율은 경쟁 배치의 축이 달라 근거가 없다.
        floorRate: method.floorRate as BidRate,
        ...marketPickOpenedRange(window),
      });
      return decisionOf(window, rounds, supplierPartyIds.length);
    }));
    if (!market.ok) return closed(["market-data-unavailable"], null);
    return market.value ?? closed(["no-linked-business"], null);
  }

  /**
   * 업체마다 그 업체 혼자의 맞춤을 한 스냅샷·한 시장 읽기로 고른다. 결과는 업체마다 `decide({ supplierPartyId, month })`를 부른 것과 같다.
   * 업체마다 따로 부르면 계정의 업체 수만큼 스냅샷과 시장 SQL이 늘어 넣을 공고 한 요청이 문장 기준을 넘었다(#1046). 시장을 읽지 못하면
   * 모든 업체가 `market-data-unavailable`로 닫힌다 — 따로 부를 때도 한 DB 장애는 모든 업체를 함께 닫았다.
   */
  async decideFirms(input: { readonly supplierPartyIds: readonly bigint[]; readonly month: KstMonth }): Promise<ReadonlyMap<bigint, MarketPickDecision>> {
    return (await this.decideFirmsWithRounds(input)).decisions;
  }

  /**
   * `decideFirms`와 같고 읽은 업체 시장 회차도 함께 돌려준다. V6가 같은 회차를 다시 읽지 않고 쓴다(ADR 0124). 시장을 읽지 못하면 회차는 null이다.
   */
  async decideFirmsWithRounds(input: { readonly supplierPartyIds: readonly bigint[]; readonly month: KstMonth }): Promise<{
    readonly decisions: ReadonlyMap<bigint, MarketPickDecision>;
    readonly rounds: ReadonlyMap<bigint, readonly FirmMarketRound[]> | null;
  }> {
    const method = MARKET_POSITION_PICK;
    const window = marketPickWindowOf(input.month);
    if (input.supplierPartyIds.length === 0) return { decisions: new Map(), rounds: new Map() };
    const market = await this.reads.read("market", async () => {
      const byFirm = await this.snapshot.run((snapshot) => this.marketRounds.findRoundsByFirm(snapshot, {
        supplierPartyIds: input.supplierPartyIds,
        floorRate: method.floorRate as BidRate,
        ...marketPickOpenedRange(window),
      }));
      return {
        decisions: new Map(input.supplierPartyIds.map((id) => [id, decisionOf(window, byFirm.get(id) ?? [], 1)] as const)),
        rounds: byFirm,
      };
    });
    if (market.ok) return market.value;
    const unavailable: MarketPickDecision = { kind: "not-applicable", method, window, reasons: ["market-data-unavailable"], marketRounds: null };
    return { decisions: new Map(input.supplierPartyIds.map((id) => [id, unavailable] as const)), rounds: null };
  }

  private async linkedParties(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly bigint[]> {
    const businesses = await this.businesses.list(snapshot, workspaceId);
    // 원본에서 아직 관측되지 않았거나 한 번호가 여러 업체를 가리키는 등록은 시장을 정할 수 없어 뺀다.
    return businesses.flatMap((business) =>
      business.supplier.kind === "linked" ? [business.supplier.supplierPartyId] : []);
  }
}

/** 읽은 시장으로 배수를 고른다. 업체 묶음 하나든 업체 하나씩이든 같은 계산을 쓴다 — 갈리면 같은 업체가 길에 따라 다른 값을 받는다. */
function decisionOf(window: MarketPickWindow, rounds: readonly MarketRound[], linkedBusinesses: number): MarketPickDecision {
  const method = MARKET_POSITION_PICK;
  if (rounds.length < method.minimumRounds) {
    return { kind: "not-applicable", method, window, reasons: ["market-rounds-below-minimum"], marketRounds: rounds.length };
  }
  // 검증한 장수는 한 장과 두 장뿐이다. 사업자가 셋 이상이어도 두 장까지만 낸다.
  const pickOf = (tickets: 1 | 2) => pickMarketMultiples({
    rounds, tickets, candidates: method.candidates, distribution: PLANNED_RATIO_DISTRIBUTION,
  });
  const single = pickOf(1);
  const pick = linkedBusinesses >= 2 ? pickOf(2) : single;
  const spares = spareMarketMultiples({
    rounds,
    candidates: method.candidates,
    distribution: PLANNED_RATIO_DISTRIBUTION,
    taken: [...pick.multiples, ...single.multiples],
    count: SPARE_COUNT,
    minimumGapTenThousandths: SPARE_MINIMUM_GAP,
  });
  return { kind: "picked", method, window, pick, single, spares, marketRounds: rounds.length, linkedBusinesses };
}

/** 결정을 공고 하나의 금액으로 바꾼다. 하한율이 관측되지 않았거나 맞춤 하한율 밖이면 그 이유로 닫는다. */
export function marketPickFor(
  decision: MarketPickDecision,
  auction: { readonly baseAmount: Money; readonly floorRate: BidRate | null },
): MarketPickResult {
  if (auction.floorRate === null) return { state: "not-applicable", reasons: ["floor-rate-unobserved"], marketRounds: null };
  if (auction.floorRate !== decision.method.floorRate) {
    return { state: "not-applicable", reasons: ["floor-rate-outside-market-pick"], marketRounds: null };
  }
  if (decision.kind === "not-applicable") {
    return { state: "not-applicable", reasons: decision.reasons, marketRounds: decision.marketRounds };
  }
  return marketPositionBids({
    baseAmount: auction.baseAmount,
    floorRate: auction.floorRate,
    pick: decision.pick,
    single: decision.single,
    marketRounds: decision.marketRounds,
    linkedBusinesses: decision.linkedBusinesses,
  });
}

/** 공고 한 줄의 맞춤 칸이다. 예비는 두 장 뒤의 3~5순위이고, 맞춤을 고르지 못했으면 비어 있다. */
export interface MarketPickCell {
  readonly result: MarketPickResult;
  readonly spares: readonly MarketPickPosition[];
}

/**
 * 결정을 공고 한 줄의 맞춤 칸(두 장·한 장·예비)으로 바꾼다. 오늘 투찰의 워크스페이스 맞춤과 학습 맞춤 워크스페이스의 다른 사업장
 * 맞춤이 같은 칸을 쓰도록 한곳에 둔다.
 */
export function marketPickCellFor(
  decision: MarketPickDecision,
  auction: { readonly baseAmount: Money; readonly floorRate: BidRate | null },
): MarketPickCell {
  const result = marketPickFor(decision, auction);
  const { floorRate } = auction;
  const spares = result.state === "applicable" && decision.kind === "picked" && floorRate !== null
    ? decision.spares.map((multiple, index): MarketPickPosition => ({
      order: index + 3,
      amount: positionAmount(auction.baseAmount, floorRate, multiple),
      baseRelativeRate: positionBaseRelativeRate(floorRate, multiple),
    }))
    : [];
  return { result, spares };
}
