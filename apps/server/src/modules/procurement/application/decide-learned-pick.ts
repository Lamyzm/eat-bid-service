/**
 * @module 책임: 오늘 투찰 한 번에서 학습 맞춤 업체(워크스페이스 스위치 또는 운영자가 둘러보는 업체)를 정하고, 그 업체의 학습 값·물러설
 * 이번 달 맞춤·같은 워크스페이스 다른 사업장의 맞춤을 한 번 모은 뒤, 그것을 공고 한 줄의 학습 맞춤 칸으로 바꾸는 일을 소유한다
 * (ADR 0076 결정 6·7).
 *
 * 값 자체는 dataplane이 계산해 mart에 두었다. 이 모듈은 고르지 않고, 그 값을 낼지 물러설지만 정한다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { positionAmount, positionBaseRelativeRate } from "../domain/bid-position-rule";
import type { KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import {
  multipleText,
  type MarketPickNotApplicableReason,
  type MarketPickPosition,
} from "../domain/market-position-pick";
import { marketPickCellFor, marketPickFor, type DecideMarketPick, type MarketPickCell, type MarketPickDecision } from "./decide-market-pick";
import type { LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";
import type { LearnedPickSwitchStore } from "./learned-pick-switch-store";

/** 학습 맞춤 업체가 지금 계산식으로 물러선 까닭이다. 공개 계약의 enum과 같은 값이다. */
export type LearnedPickFallbackReason =
  | "model-missing"
  | "value-missing"
  | "auction-inputs-changed"
  | "memory-below-minimum"
  | "registration-unlinked"
  | "learned-data-unavailable";

/**
 * 누구의 학습 맞춤을 볼지다. 워크스페이스는 켜진 스위치 한 줄이 업체를 정하고, 둘러보기는 운영자가 고른 업체 하나다 — 둘러보기는
 * 스위치를 보지 않는다. 값 읽기가 워크스페이스와 무관하게 같은 값을 내므로 같은 업체면 같은 값이 보인다(ADR 0076 결정 6).
 */
export type LearnedPickScope =
  | { readonly kind: "workspace"; readonly workspaceId: bigint }
  | { readonly kind: "firm"; readonly supplierPartyId: bigint };

export type LearnedPickDecision =
  | { readonly kind: "off" }
  | {
    readonly kind: "on";
    readonly supplierPartyId: bigint;
    /** 워크스페이스의 등록 사업자가 지금도 이 업체에 이어지는가. 끊겼으면 모든 줄이 물러선다(ADR 0076 결정 7). 둘러보기는 늘 참이다. */
    readonly linked: boolean;
    /** 값 표를 읽지 못했으면 null이다. 장애로 넣을 공고 전체를 잃지 않게 모든 줄이 물러선다. */
    readonly values: LearnedPickValues | null;
    /** 그 업체 혼자의 이번 달 맞춤(B0)이다. 물러설 때 이 한 장을 낸다. */
    readonly fallback: MarketPickDecision;
    /** 같은 워크스페이스 다른 사업장의 지금 계산식 맞춤이다. 다른 사업장이 없거나 둘러보기면 null이다. */
    readonly others: MarketPickDecision | null;
  };

export type LearnedFirmCellRecord =
  | {
    readonly state: "learned";
    readonly model: LearnedPickModelRecord;
    readonly memoryRounds: number;
    readonly position: Omit<MarketPickPosition, "order">;
  }
  | {
    readonly state: "fallback";
    readonly reason: LearnedPickFallbackReason;
    readonly position: Omit<MarketPickPosition, "order">;
    readonly marketRounds: number;
  }
  | {
    readonly state: "not-applicable";
    readonly reason: LearnedPickFallbackReason;
    readonly reasons: readonly MarketPickNotApplicableReason[];
  };

export interface LearnedPickCellRecord {
  readonly firm: LearnedFirmCellRecord;
  readonly others: MarketPickCell | null;
}

interface LearnedTarget {
  readonly supplierPartyId: bigint;
  readonly linked: boolean;
  readonly others: readonly bigint[];
}

export class DecideLearnedPick {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly switches: LearnedPickSwitchStore,
    private readonly reader: LearnedPickReader,
    private readonly decideMarketPick: DecideMarketPick,
  ) {}

  /**
   * 스위치와 등록 연결은 한 읽기 스냅샷에서 본다. 둘이 다른 시점을 보면 방금 끊긴 업체에 학습 값을 낼 수 있다. 스위치를 읽지 못하면
   * 던진다 — "꺼짐"으로 삼키면 켜 둔 업체가 아무 표시 없이 지금 계산식 값을 받는다. 값 표 장애는 줄마다 까닭을 남기고 물러선다.
   * 맞춤 달은 호출자가 넘긴다. 공고 목록과 같은 기준 시각의 달이어야 한다.
   */
  async decide(input: {
    readonly scope: LearnedPickScope;
    readonly month: KstMonth;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<LearnedPickDecision> {
    const { scope } = input;
    const target = scope.kind === "firm"
      ? { supplierPartyId: scope.supplierPartyId, linked: true, others: [] }
      : await this.snapshot.run((snapshot) => this.workspaceTarget(snapshot, scope.workspaceId));
    if (target === null) return { kind: "off" };
    const { supplierPartyId } = target;
    const [values, fallback, others] = await Promise.all([
      this.reader.read({ supplierPartyId, auctionAttemptIds: input.auctionAttemptIds }).catch(() => null),
      this.decideMarketPick.decide({ supplierPartyId, month: input.month }),
      target.others.length === 0
        ? Promise.resolve(null)
        : this.decideMarketPick.decide({ supplierPartyIds: target.others, month: input.month }),
    ]);
    return { kind: "on", supplierPartyId, linked: target.linked, values, fallback, others };
  }

  private async workspaceTarget(snapshot: TransactionHandle, workspaceId: bigint): Promise<LearnedTarget | null> {
    const enabled = await this.switches.findEnabled(snapshot, workspaceId);
    if (enabled === null) return null;
    const businesses = await this.businesses.list(snapshot, workspaceId);
    // 원본에서 아직 관측되지 않았거나 한 번호가 여러 업체를 가리키는 등록은 업체를 정할 수 없어 뺀다(맞춤과 같은 규칙).
    const linkedParties = [...new Set(businesses.flatMap((business) =>
      business.supplier.kind === "linked" ? [business.supplier.supplierPartyId] : []))];
    return {
      supplierPartyId: enabled.supplierPartyId,
      linked: linkedParties.includes(enabled.supplierPartyId),
      others: linkedParties.filter((party) => party !== enabled.supplierPartyId),
    };
  }
}

type LearnedLookupOutcome =
  | { readonly kind: "value"; readonly multipleTenThousandths: number; readonly memoryRounds: number; readonly model: LearnedPickModelRecord }
  | { readonly kind: "fallback"; readonly reason: LearnedPickFallbackReason };

/**
 * 물러선 까닭의 순서다. 등록이 끊겼거나 값 표를 읽지 못했으면 값 줄을 볼 수 없다. 값 줄이 없을 때는 모형이 없는 것이 먼저다 — 모형이
 * 없으면 기억이 몇 건이든 값이 없다. 기억 70건 미만은 학습 맞춤과 이번 달 맞춤이 같은 문턱이라 그 업체 혼자의 맞춤 결정으로 가린다.
 */
function lookupOf(decision: Extract<LearnedPickDecision, { kind: "on" }>, auctionAttemptId: bigint): LearnedLookupOutcome {
  const fallback = (reason: LearnedPickFallbackReason): LearnedLookupOutcome => ({ kind: "fallback", reason });
  if (!decision.linked) return fallback("registration-unlinked");
  if (decision.values === null) return fallback("learned-data-unavailable");
  const lookup = decision.values.byAuction.get(auctionAttemptId);
  if (lookup?.kind === "value") return lookup;
  if (lookup?.kind === "auction-inputs-changed") return fallback("auction-inputs-changed");
  if (lookup !== undefined && !lookup.modelAvailable) return fallback("model-missing");
  if (decision.fallback.kind === "not-applicable" && decision.fallback.reasons.includes("market-rounds-below-minimum")) {
    return fallback("memory-below-minimum");
  }
  return fallback("value-missing");
}

/**
 * 결정을 공고 한 줄의 학습 맞춤 칸으로 바꾼다. 하한율 90% 공고만이다 — 88%와 하한율 미관측 공고는 지금 규칙 그대로라 칸이 없다
 * (ADR 0076 결정 1). 금액은 저장하지 않은 배수와 지금 기초금액·하한율로 지금 식(원 단위 올림)을 써서 만든다(결정 2).
 */
export function learnedPickFor(
  decision: LearnedPickDecision,
  auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money; readonly floorRate: BidRate | null },
): LearnedPickCellRecord | null {
  if (decision.kind === "off") return null;
  const { baseAmount, floorRate } = auction;
  if (floorRate === null || floorRate !== LEARNED_PICK_FLOOR_RATE) return null;
  const others = decision.others === null ? null : marketPickCellFor(decision.others, { baseAmount, floorRate });
  const lookup = lookupOf(decision, auction.auctionAttemptId);
  if (lookup.kind === "value") {
    const multiple = multipleText(lookup.multipleTenThousandths);
    return {
      firm: {
        state: "learned",
        model: lookup.model,
        memoryRounds: lookup.memoryRounds,
        position: {
          amount: positionAmount(baseAmount, floorRate, multiple),
          baseRelativeRate: positionBaseRelativeRate(floorRate, multiple),
        },
      },
      others,
    };
  }
  const result = marketPickFor(decision.fallback, { baseAmount, floorRate });
  const firm: LearnedFirmCellRecord = result.state === "applicable"
    ? {
      state: "fallback",
      reason: lookup.reason,
      position: { amount: result.single.amount, baseRelativeRate: result.single.baseRelativeRate },
      marketRounds: result.marketRounds,
    }
    : { state: "not-applicable", reason: lookup.reason, reasons: result.reasons };
  return { firm, others };
}
