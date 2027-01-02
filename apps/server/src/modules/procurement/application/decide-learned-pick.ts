/**
 * @module 책임: 오늘 투찰 한 번에서 업체마다(계정에 등록된 업체 전부, 또는 운영자가 둘러보는 업체 하나) 학습 값과 물러설 그 업체 혼자의
 * 이번 달 맞춤을 한 번 모은 뒤, 그것을 공고 한 줄의 학습 맞춤 칸으로 바꾸는 일을 소유한다(ADR 0076 결정 6·7, #827).
 *
 * 값 자체는 dataplane이 계산해 mart에 두었다. 이 모듈은 고르지 않고, 그 값을 낼지 물러설지만 정한다. 결정은 업체 하나의 것이고 계정의 다른
 * 사업장을 보지 않는다. 고객이 받는 사업장 값은 이 결정이 아니라 번호표(`shared/value-split`)가 정한다(ADR 0148). 그래서 계정을 물을 때 업체 결정은
 * 값 모델 목록을 그리는 화면에만 만든다.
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
import type { AccountLearnedFirmReader } from "./account-learned-firm";
import type { DecideFirmValueModels, FirmValueModels } from "./decide-firm-value-models";
import { marketPickFor, type DecideMarketPick, type MarketPickDecision } from "./decide-market-pick";
import type { LearnedPickModelRecord, LearnedPickFirmsReader, LearnedPickValues } from "./learned-pick-reader";
import type { ValueReads } from "../shared/value-reads/application/value-reads";

/** 학습 맞춤 업체가 지금 계산식으로 물러선 까닭이다. 공개 계약의 enum과 같은 값이다. */
export type LearnedPickFallbackReason =
  | "model-missing"
  | "no-value"
  | "auction-inputs-changed"
  | "registration-unlinked"
  | "learned-data-unavailable";

/**
 * 누구의 학습 맞춤을 볼지다. 계정은 업체로 이어진 첫 등록 사업장의 업체이고(옛 학습 맞춤 칸 하나를 위한 것이다 — 사업장 값 칸은
 * `decideForWorkspace`가 업체마다 낸다), 둘러보기는 운영자가 고른 업체 하나다. 값 읽기가 워크스페이스와 무관하게 같은 값을 내므로 같은
 * 업체면 같은 값이 보인다(ADR 0076 결정 6).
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
    /**
     * 값 표를 읽지 못했으면 null이다. 장애로 넣을 공고 전체를 잃지 않게 옛 학습 맞춤 칸은 까닭을 달고 물러선다. 사업장 값 칸은 물러선 값을
     * 내지 않고 읽지 못함으로 닫는다(`businessValueFor`, #1308).
     */
    readonly values: LearnedPickValues | null;
    /** 그 업체 혼자의 이번 달 맞춤(B0)이다. 물러설 때 이 한 장을 낸다. */
    readonly fallback: MarketPickDecision;
    /**
     * 이번 달 선정과 V6 값이다(ADR 0124). 선정은 늘 있고(고객 값 한 칸이 선정 모델을 먼저 쓴다), V6 값은 선정이 V6이거나 모델 목록을
     * 요청한 화면(`include=value-models`)에서만 있다. 값 모델 재료를 주입받지 않은 결정(시험 등)은 `undefined`, 읽지 못했으면 null이다.
     */
    readonly models?: FirmValueModels | null;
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
}

interface LearnedPickInput {
  readonly scope: LearnedPickScope;
  readonly month: KstMonth;
  readonly auctionAttemptIds: readonly bigint[];
  /** 모델 목록 전체(모든 모델의 이 공고 값)를 그린다. 계정을 물을 때는 이것을 켠 화면만 업체 결정을 받는다. */
  readonly withModels?: boolean;
}

/** 계정의 활성 등록 사업장 하나다. 원본 업체로 아직 이어지지 않은 번호는 `supplierPartyId`가 null이다. `order`는 등록 순서(1부터)다. */
export interface WorkspaceBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
  readonly order: number;
  /** 사업자등록번호다. 다시 등록한 사업장과 다른 계정의 같은 사업장을 찾는 대조 키로만 쓰고 응답·로그에 싣지 않는다. */
  readonly businessNumber: string;
}

/** 계정 하나의 사업장과 업체마다의 재료다. 원본 업체로 이어지지 않은 사업장은 두 map에 없다. */
export interface WorkspaceLearnedPick {
  readonly businesses: readonly WorkspaceBusinessRecord[];
  /** 업체마다 그 업체 혼자의 이번 달 맞춤이다. 전국 규칙 값을 받은 칸에 기록이 적다는 까닭을 붙일 때 쓴다(`fewBidsOf`). */
  readonly markets: ReadonlyMap<bigint, MarketPickDecision>;
  /** 값 모델 목록에 쓸 업체 결정이다. 모델 목록을 청하지 않았으면(`withModels`) 비어 있다. */
  readonly firms: ReadonlyMap<bigint, LearnedPickDecision>;
}

/** 사업장 하나의 모델 목록에 쓸 결정이다. 업체로 이어지지 않았으면 학습 값이 없어 `off`다. */
export function decisionForBusiness(valued: WorkspaceLearnedPick, business: { readonly supplierPartyId: bigint | null }): LearnedPickDecision {
  return business.supplierPartyId === null ? { kind: "off" } : valued.firms.get(business.supplierPartyId) ?? { kind: "off" };
}

/** 업체 하나의 K2 값 줄이 읽기 계약을 어겼다(`LearnedPickFirmsReader.readFirms`의 null). 로그에는 이 이름만 남고 업체는 남지 않는다. */
export class LearnedPickRowsInvalid extends Error {
  constructor() {
    super("Learned pick rows of a firm violate the read contract");
    this.name = "LearnedPickRowsInvalid";
  }
}

/** 사업장 하나가 이어진 업체의 이번 달 맞춤이다. 업체로 이어지지 않았으면 null이다. */
export function marketForBusiness(valued: WorkspaceLearnedPick, business: { readonly supplierPartyId: bigint | null }): MarketPickDecision | null {
  return business.supplierPartyId === null ? null : valued.markets.get(business.supplierPartyId) ?? null;
}

export class DecideLearnedPick {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly accounts: Pick<AccountLearnedFirmReader, "readBusinesses">,
    private readonly reader: LearnedPickFirmsReader,
    private readonly decideMarketPick: DecideMarketPick,
    private readonly reads: ValueReads,
    private readonly decideModels: Pick<DecideFirmValueModels, "decide" | "decideFirms"> | null = null,
  ) {}

  /**
   * 등록·번호 대조는 한 읽기 스냅샷에서 본다. 읽지 못하면 던진다 — "꺼짐"으로 삼키면 값을 받던 업체가 아무 표시 없이 값을 잃는다.
   * 값 표 장애는 줄마다 까닭을 남기고 물러선다. 맞춤 달은 호출자가 넘긴다. 공고 목록과 같은 기준 시각의 달이어야 한다.
   */
  async decide(input: LearnedPickInput): Promise<LearnedPickDecision> {
    const { scope } = input;
    const supplierPartyId = scope.kind === "firm" ? scope.supplierPartyId : await this.firstFirm(scope.workspaceId);
    return supplierPartyId === undefined ? { kind: "off" } : await this.decideFor(input, supplierPartyId);
  }

  private async firstFirm(workspaceId: bigint): Promise<bigint | undefined> {
    return firmsOf(await this.businessesOf(workspaceId))[0];
  }

  /** 계정의 활성 등록 사업장이다(등록 순). 계정이 등록한 사업장은 모두 값을 받는다. 값 받는 업체 하나를 고르는 지정은 보지 않는다(#827). */
  async businessesOf(workspaceId: bigint): Promise<readonly WorkspaceBusinessRecord[]> {
    return (await this.snapshot.run((snapshot) => this.accounts.readBusinesses(snapshot, workspaceId)))
      .map((business, index) => ({ ...business, order: index + 1 }));
  }

  /**
   * 계정의 사업장 목록과 업체마다의 재료를 함께 낸다(#533, #827). 재료는 이 목록의 업체만 읽는다. 부르는 쪽이 목록을 따로 읽으면 방금 빠진 등록에 값을
   * 낼 수 있다. K2 값 줄과 선정은 `withModels`일 때만 읽는다. 고객이 받는 값은 번호표가 정하므로 다른 화면에는 쓰이지 않는다.
   */
  async decideForWorkspace(input: Omit<LearnedPickInput, "scope"> & { readonly workspaceId: bigint }): Promise<WorkspaceLearnedPick> {
    const businesses = await this.businessesOf(input.workspaceId);
    const supplierPartyIds = firmsOf(businesses);
    if (supplierPartyIds.length === 0) return { businesses, markets: new Map(), firms: new Map() };
    if (input.withModels === true) return { businesses, ...await this.decideForFirms(input, supplierPartyIds) };
    return { businesses, markets: await this.decideMarketPick.decideFirms({ supplierPartyIds, month: input.month }), firms: new Map() };
  }

  /**
   * 업체마다 `decideFor`와 같은 결정을 업체 수와 무관한 읽기 두 번(값 표 하나, 맞춤 시장 하나)으로 낸다. 업체마다 따로 부르면 넣을 공고 한
   * 요청의 문장 수가 계정의 업체 수에 비례해 기준을 넘었다(#1046). 값 표 장애는 업체마다 따로 부를 때처럼 그 업체를 물러서게 한다.
   */
  private async decideForFirms(
    input: Omit<LearnedPickInput, "scope">,
    supplierPartyIds: readonly bigint[],
  ): Promise<Pick<WorkspaceLearnedPick, "firms" | "markets">> {
    const [read, market] = await Promise.all([
      this.reads.read("learned", () => this.reader.readFirms({ supplierPartyIds, auctionAttemptIds: input.auctionAttemptIds })),
      this.decideMarketPick.decideFirmsWithRounds({ supplierPartyIds, month: input.month }),
    ]);
    const values: ReadonlyMap<bigint, LearnedPickValues | null> = read.ok ? read.value : new Map();
    if (read.ok && supplierPartyIds.some((id) => (values.get(id) ?? null) === null)) this.reads.fail("learned", new LearnedPickRowsInvalid());
    const fallbacks = market.decisions;
    // V6는 B0가 읽은 업체 시장 회차로 고른다(ADR 0124, ADR 0125).
    const models = this.decideModels === null
      ? null
      : await this.decideModels.decideFirms({
        supplierPartyIds,
        auctionAttemptIds: input.auctionAttemptIds,
        roundsByFirm: market.rounds,
      });
    const firms = new Map(supplierPartyIds.map((supplierPartyId): [bigint, LearnedPickDecision] => {
      const fallback = fallbacks.get(supplierPartyId);
      // decideFirms는 물은 업체마다 답한다. 빠졌다면 계약이 깨진 것이라 숨기지 않고 던진다.
      if (fallback === undefined) throw new Error(`업체 ${supplierPartyId}의 맞춤 결정이 없다`);
      const decision = { kind: "on", supplierPartyId, linked: true, values: values.get(supplierPartyId) ?? null, fallback } as const;
      return [supplierPartyId, models === null ? decision : { ...decision, models: models.get(supplierPartyId) ?? null }];
    }));
    return { firms, markets: fallbacks };
  }

  private async decideFor(input: Omit<LearnedPickInput, "scope">, supplierPartyId: bigint): Promise<LearnedPickDecision> {
    const [read, fallback, models] = await Promise.all([
      this.reads.read("learned", () => this.reader.read({ supplierPartyId, auctionAttemptIds: input.auctionAttemptIds })),
      this.decideMarketPick.decide({ supplierPartyId, month: input.month }),
      this.decideModels === null
        ? Promise.resolve(undefined)
        : this.decideModels.decide({ supplierPartyId, auctionAttemptIds: input.auctionAttemptIds, allModels: input.withModels === true }),
    ]);
    const values = read.ok ? read.value : null;
    return models === undefined
      ? { kind: "on", supplierPartyId, linked: true, values, fallback }
      : { kind: "on", supplierPartyId, linked: true, values, fallback, models };
  }
}

/**
 * 계정에서 값을 받을 업체들이다. 등록 순이고 같은 업체는 한 번이다. 같은 번호가 다른 계정에 있어도 빼지 않는다(#473). 원본 업체로
 * 이어지지 않은 등록은 업체를 정할 수 없어 뺀다 — 그 사업장은 전국 규칙을 받는다.
 */
function firmsOf(businesses: readonly { readonly supplierPartyId: bigint | null }[]): bigint[] {
  return [...new Set(businesses.flatMap((business) => business.supplierPartyId === null ? [] : [business.supplierPartyId]))];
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
  return { firm: firmCellOf(decision, auction.auctionAttemptId, { baseAmount, floorRate }) };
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
