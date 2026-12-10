/**
 * @module 책임: 오늘 투찰 한 번에서 학습 맞춤 업체(계정의 학습 지정 또는 운영자가 둘러보는 업체)를 정하고, 그 업체의 학습 값·물러설
 * 이번 달 맞춤·같은 워크스페이스 다른 사업장의 맞춤을 한 번 모은 뒤, 그것을 공고 한 줄의 학습 맞춤 칸으로 바꾸는 일을 소유한다
 * (ADR 0076 결정 6·7, ADR 0089 결정 3·4).
 *
 * 값 자체는 dataplane이 계산해 mart에 두었다. 이 모듈은 고르지 않고, 그 값을 낼지 물러설지만 정한다. 다만 같은 워크스페이스
 * 사업장끼리 한 공고에 같은 금액이 나가지 않게 다른 사업장 칸을 고쳐 쓰는 일은 여기서 한다 — 두 값이 처음 만나는 곳이 여기다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { positionAmount, positionBaseRelativeRate } from "../domain/bid-position-rule";
import type { KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import {
  multipleText,
  type MarketPickNotApplicableReason,
  type MarketPickPosition,
} from "../domain/market-position-pick";
import type { AccountLearnedFirm, AccountLearnedFirmReader } from "./account-learned-firm";
import { marketPickCellFor, marketPickFor, type DecideMarketPick, type MarketPickCell, type MarketPickDecision } from "./decide-market-pick";
import type { LearnedPickModelRecord, LearnedPickReader, LearnedPickValues } from "./learned-pick-reader";

/** 학습 맞춤 업체가 지금 계산식으로 물러선 까닭이다. 공개 계약의 enum과 같은 값이다. */
export type LearnedPickFallbackReason =
  | "model-missing"
  | "no-value"
  | "auction-inputs-changed"
  | "registration-unlinked"
  | "learned-data-unavailable";

/**
 * 누구의 학습 맞춤을 볼지다. 계정은 학습 지정(없으면 값을 받는 첫 사업장)이 업체를 정하고, 둘러보기는 운영자가 고른 업체 하나다 —
 * 둘러보기는 지정을 보지 않는다. 값 읽기가 워크스페이스와 무관하게 같은 값을 내므로 같은 업체면 같은 값이 보인다(ADR 0076 결정 6).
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
    /** `others`를 고른 업체들이다. 등록 순이며, 사업장 하나에 집 안 맞춤의 어느 자리를 줄지 이 순서가 정한다. */
    readonly otherSupplierPartyIds: readonly bigint[];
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

interface LearnedPickInput {
  readonly scope: LearnedPickScope;
  readonly month: KstMonth;
  readonly auctionAttemptIds: readonly bigint[];
}

/** 계정의 활성 등록 사업장 하나다. 원본 업체로 아직 이어지지 않은 번호는 `supplierPartyId`가 null이다. `order`는 등록 순서(1부터)다. */
export interface WorkspaceBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
  readonly order: number;
}

interface LearnedTarget {
  readonly supplierPartyId: bigint;
  readonly linked: boolean;
  readonly others: readonly bigint[];
}

export class DecideLearnedPick {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly accounts: Pick<AccountLearnedFirmReader, "readForValues">,
    private readonly reader: LearnedPickReader,
    private readonly decideMarketPick: DecideMarketPick,
  ) {}

  /**
   * 학습 지정·등록·번호 연결은 한 읽기 스냅샷에서 본다. 다른 시점을 보면 방금 다른 계정에 넘어간 번호에 값을 낼 수 있다. 읽지
   * 못하면 던진다 — "꺼짐"으로 삼키면 값을 받던 업체가 아무 표시 없이 값을 잃는다. 값 표 장애는 줄마다 까닭을 남기고 물러선다.
   * 맞춤 달은 호출자가 넘긴다. 공고 목록과 같은 기준 시각의 달이어야 한다.
   */
  async decide(input: LearnedPickInput): Promise<LearnedPickDecision> {
    const { scope } = input;
    const target = scope.kind === "firm"
      ? { supplierPartyId: scope.supplierPartyId, linked: true, others: [] }
      : await this.snapshot.run(async (snapshot) =>
        targetOf(await this.accounts.readForValues(snapshot, scope.workspaceId)));
    return await this.decideFor(input, target);
  }

  /**
   * 계정의 활성 등록 사업장 목록과 결정을 함께 낸다(#533). 사업장 값 칸은 학습 업체·다른 사업장·아직 안 이어진 번호를 가르고 규칙 자리를
   * 등록 순서로 주므로, 결정과 같은 스냅샷의 목록이어야 방금 바뀐 등록에 남의 자리를 주지 않는다.
   */
  async decideForWorkspace(input: Omit<LearnedPickInput, "scope"> & { readonly workspaceId: bigint }): Promise<{
    readonly decision: LearnedPickDecision;
    readonly businesses: readonly WorkspaceBusinessRecord[];
  }> {
    const account = await this.snapshot.run((snapshot) => this.accounts.readForValues(snapshot, input.workspaceId));
    const decision = await this.decideFor({ ...input, scope: { kind: "workspace", workspaceId: input.workspaceId } }, targetOf(account));
    const businesses = account.businesses.map((business, index) => ({
      registeredBusinessId: business.registeredBusinessId,
      supplierPartyId: business.supplierPartyId,
      order: index + 1,
    }));
    return { decision, businesses };
  }

  private async decideFor(input: LearnedPickInput, target: LearnedTarget | null): Promise<LearnedPickDecision> {
    if (target === null) return { kind: "off" };
    const { supplierPartyId } = target;
    const [values, fallback, others] = await Promise.all([
      this.reader.read({ supplierPartyId, auctionAttemptIds: input.auctionAttemptIds }).catch(() => null),
      this.decideMarketPick.decide({ supplierPartyId, month: input.month }),
      target.others.length === 0
        ? Promise.resolve(null)
        : this.decideMarketPick.decide({ supplierPartyIds: target.others, month: input.month }),
    ]);
    return { kind: "on", supplierPartyId, linked: target.linked, values, fallback, others, otherSupplierPartyIds: target.others };
  }
}

function targetOf(account: AccountLearnedFirm): LearnedTarget | null {
  if (account.learnedFirm === null) return null;
  const learned = account.learnedFirm.supplierPartyId;
  // 같은 번호가 다른 계정에 있어도 빼지 않는다(#473 — 막지 않고 운영자가 보고 조치한다). 원본 업체로 이어지지 않은 등록은 업체를
  // 정할 수 없어 뺀다(맞춤과 같은 규칙).
  const heldParties = [...new Set(account.businesses.flatMap((business) =>
    business.holds && business.supplierPartyId !== null ? [business.supplierPartyId] : []))];
  return { supplierPartyId: learned, linked: true, others: heldParties.filter((party) => party !== learned) };
}

type LearnedLookupOutcome =
  | { readonly kind: "value"; readonly multipleTenThousandths: number; readonly memoryRounds: number; readonly model: LearnedPickModelRecord }
  | { readonly kind: "fallback"; readonly reason: LearnedPickFallbackReason };

/**
 * 물러선 까닭의 순서다. 등록이 끊겼거나 값 표를 읽지 못했으면 값 줄을 볼 수 없다. 값 줄이 없을 때는 모형이 없는 것이 먼저다 — 모형이
 * 없으면 기억이 몇 건이든 값이 없다. 모형이 있는데 값 줄이 없으면 기억 문턱 미달이든 다른 까닭이든 값 없음 하나다. 둘을 가르려면
 * dataplane이 값을 만들 때 쓴 기억 창을 서버가 다시 세야 하는데, 그 창과 어긋나면 까닭이 틀린다(2026-12 판단, #257).
 */
function lookupOf(decision: Extract<LearnedPickDecision, { kind: "on" }>, auctionAttemptId: bigint): LearnedLookupOutcome {
  const fallback = (reason: LearnedPickFallbackReason): LearnedLookupOutcome => ({ kind: "fallback", reason });
  if (!decision.linked) return fallback("registration-unlinked");
  if (decision.values === null) return fallback("learned-data-unavailable");
  const lookup = decision.values.byAuction.get(auctionAttemptId);
  if (lookup?.kind === "value") return lookup;
  if (lookup?.kind === "auction-inputs-changed") return fallback("auction-inputs-changed");
  if (lookup !== undefined && !lookup.modelAvailable) return fallback("model-missing");
  return fallback("no-value");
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
  const firm = firmCellOf(decision, auction.auctionAttemptId, { baseAmount, floorRate });
  const marketCell = decision.others === null ? null : marketPickCellFor(decision.others, { baseAmount, floorRate });
  const others = marketCell === null || firm.state === "not-applicable" ? marketCell : apartFromFirm(marketCell, firm.position.amount);
  return { firm, others };
}

/**
 * 학습 업체가 아닌 사업장 하나가 받을 집 안 조율 값이다(ADR 0089 결정 4, 사용자 결정 A). 집 안 맞춤은 다른 사업장 전체로 한 번 고른
 * 두 장(하나면 한 장)과 예비다. 등록 순으로 세운 사업장에 낮은 금액부터 자리를 주고, 자리가 모자라면 예비를 차례로 준다 — 한 집
 * 사업장끼리 같은 금액을 받지 않게 하는 규칙이 학습 업체와 겹친 자리를 예비로 바꾸는 규칙(`apartFromFirm`)과 같다. 예비까지 모자라면
 * 같은 금액을 내느니 값을 내지 않는다.
 *
 * 응답 계약에는 집 안 조율 값을 가르는 상태가 없다. 배포된 확장이 strict 응답을 거부하지 않도록 학습 값이 없어 물러선 칸
 * (`fallback`·`no-value`)으로 싣는다 — 확장은 두 상태를 같은 값으로 보인다.
 */
export function householdPickFor(
  decision: LearnedPickDecision,
  auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money; readonly floorRate: BidRate | null },
  supplierPartyId: bigint,
): LearnedFirmCellRecord | null {
  if (decision.kind === "off") return null;
  const index = decision.otherSupplierPartyIds.indexOf(supplierPartyId);
  if (index < 0) return null;
  const cell = learnedPickFor(decision, auction)?.others ?? null;
  if (cell === null) return null;
  const { result } = cell;
  if (result.state !== "applicable") {
    return { state: "not-applicable", reason: "no-value", reasons: result.reasons };
  }
  const position = result.positions[index] ?? cell.spares[index - result.positions.length];
  if (position === undefined) return { state: "not-applicable", reason: "no-value", reasons: [] };
  return {
    state: "fallback",
    reason: "no-value",
    position: { amount: position.amount, baseRelativeRate: position.baseRelativeRate },
    marketRounds: result.marketRounds,
  };
}

function firmCellOf(
  decision: Extract<LearnedPickDecision, { kind: "on" }>,
  auctionAttemptId: bigint,
  auction: { readonly baseAmount: Money; readonly floorRate: BidRate },
): LearnedFirmCellRecord {
  const { baseAmount, floorRate } = auction;
  const lookup = lookupOf(decision, auctionAttemptId);
  if (lookup.kind === "value") {
    const multiple = multipleText(lookup.multipleTenThousandths);
    return {
      state: "learned",
      model: lookup.model,
      memoryRounds: lookup.memoryRounds,
      position: {
        amount: positionAmount(baseAmount, floorRate, multiple),
        baseRelativeRate: positionBaseRelativeRate(floorRate, multiple),
      },
    };
  }
  const result = marketPickFor(decision.fallback, { baseAmount, floorRate });
  return result.state === "applicable"
    ? {
      state: "fallback",
      reason: lookup.reason,
      position: { amount: result.single.amount, baseRelativeRate: result.single.baseRelativeRate },
      marketRounds: result.marketRounds,
    }
    : { state: "not-applicable", reason: lookup.reason, reasons: result.reasons };
}

/** 금액은 모두 소수 둘째 자리 canonical 표기라 소수점을 뗀 정수로 견준다. */
function centsOf(money: Money): bigint {
  return BigInt(money.amount.replace(".", ""));
}

function sameAmount(left: Money, right: Money): boolean {
  return left.currency === right.currency && left.amount === right.amount;
}

/**
 * 같은 워크스페이스 사업장끼리 한 공고에 원 단위까지 같은 금액을 내지 않는다. 학습 업체 값과 다른 사업장 맞춤은 따로 고르지만 같은
 * 0.0001 배수 격자를 쓰므로 같은 배수가 나올 수 있고, 같은 금액 두 장은 덮는 구간을 넓히지 못한 채 서로의 낙찰만 나눈다.
 *
 * 학습 업체 금액(학습 값이든 물러선 한 장이든)은 그대로 두고, 다른 사업장 칸에서 그 금액과 같은 자리(두 장·한 장)를 첫 예비 자리로
 * 바꾼다. 예비는 이미 고른 자리에서 떨어뜨려 기대 순으로 고른 다음 자리다(PDR-0008). 두 장은 낮은 금액이 1번이 되게 다시 세우고, 쓴
 * 예비는 예비 목록에서 뺀다. 예비는 고른 자리(두 장·한 장 모두)에서 0.0005 이상 떨어져 있어 겹친 자리가 있으면 첫 예비를 늘 쓸 수
 * 있다 — 그래도 못 찾으면 같은 금액을 내느니 실패를 올린다.
 */
export function apartFromFirm(cell: MarketPickCell, firmAmount: Money): MarketPickCell {
  const { result } = cell;
  if (result.state !== "applicable") return cell;
  const clashes = (position: { readonly amount: Money }) => sameAmount(position.amount, firmAmount);
  if (!result.positions.some(clashes) && !clashes(result.single)) return cell;
  const kept = result.positions.filter((position) => !clashes(position));
  const replacement = cell.spares.find((spare) =>
    !clashes(spare) && !kept.some((position) => sameAmount(position.amount, spare.amount)));
  if (replacement === undefined) throw new Error("학습 업체 금액과 겹친 다른 사업장 자리를 대신할 예비 자리가 없다");
  const swap = (position: MarketPickPosition): MarketPickPosition => clashes(position)
    ? { order: position.order, amount: replacement.amount, baseRelativeRate: replacement.baseRelativeRate }
    : position;
  const positions = result.positions.map(swap)
    .sort((left, right) => (centsOf(left.amount) < centsOf(right.amount) ? -1 : centsOf(left.amount) > centsOf(right.amount) ? 1 : 0))
    .map((position, index) => ({ ...position, order: index + 1 }));
  return {
    result: { ...result, positions, single: swap(result.single) },
    spares: cell.spares.filter((spare) => spare !== replacement).map((spare, index) => ({ ...spare, order: index + 3 })),
  };
}
