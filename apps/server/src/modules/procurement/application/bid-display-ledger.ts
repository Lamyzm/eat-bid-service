/**
 * @module 책임: 오늘 투찰·공고 상세가 내보낸 방법별 금액을 화면 장부 항목으로 바꾸는 규칙과 그 장부 port를 소유한다.
 *
 * 복기는 그때 화면에 보인 값과 개찰 사실을 대조한다(PDR-0008 결정 7, ADR 0068). 그래서 장부 항목은 화면이 실제로 그리는 것과 같아야
 * 한다 — 오늘 투찰은 하한율 88% 공고에 금액을 보이지 않으므로 그 행을 남기지 않고, 공고 상세는 88%에도 전국 공식 금액을 보이므로 남긴다.
 */
import type { BaseRelativeBidRate, BidRate, Temporal } from "@eatbid/domain";

import { BID_POSITION_RULE, type BidPositionResult } from "../domain/bid-position-rule";
import type { MarketPickResult } from "../domain/market-position-pick";
import { learnedPickVersion } from "../domain/learned-pick-table";
import type { LearnedFirmCellRecord, LearnedPickCellRecord, LearnedPickDecision } from "./decide-learned-pick";
import type { AuctionBidPositionRecord } from "./find-auction-bid-position";
import type { MarketPickCell, MarketPickDecision } from "./decide-market-pick";
import type { MorningHabitDecision, MorningHabitPickResult } from "./decide-morning-habit-pick";

/** `learned`는 학습 맞춤(ADR 0076 결정 9)이다. 판은 모형 sha256 앞 12자리다. */
export type BidDisplayMethod = "market-pick" | "national-rule" | "morning-habit" | "learned" | "segment-pick";

/**
 * 복기가 대조하는 방법이다. 학습 맞춤의 복기는 같은 공고의 이번 달 맞춤 값과 나란히 다시 재는 따로 세기라(ADR 0076 결정 12) 이 복기
 * 화면의 방법 목록에 아직 넣지 않는다 — 장부 reader가 그 줄을 거른다. 이번 달 선정 V6 줄(`segment-pick`, ADR 0124)도 같은 업체 모델 값이라
 * 모델별 복기(ADR 0114 결정 6a)가 들어올 때 함께 넣는다.
 */
export type ReviewedDisplayMethod = Exclude<BidDisplayMethod, "learned" | "segment-pick">;

export interface BidDisplayEntry {
  readonly auctionAttemptId: bigint;
  /**
   * 값을 받은 업체다. 업체 하나에 보인 값(학습 맞춤, 그 업체가 물러선 맞춤, 전국 공식에서 받은 다음 순위의 번호)만 채운다. 한 계정의 사업장 여럿이 같은
   * 금액을 받아도 업체마다 줄이 달라야 중복 투찰을 업체 단위로 센다(ADR 0089 결정 5). 계정 전체에 보인 값(전국 공식 1순위·이번 달 맞춤·아침 갱신)과
   * 업체로 이어지지 않은 사업장이 받은 번호는 null이다(ADR 0156 결정 2).
   */
  readonly supplierPartyId: bigint | null;
  readonly method: BidDisplayMethod;
  readonly methodVersion: string;
  readonly floorRate: BidRate;
  /** 1번, 있으면 2번이다. 화면의 기초금액 대비 % 그대로다 — 사정률은 이 값을 하한율로 나눈 것이다(ADR 0066). */
  readonly baseRelativeRates: readonly [BaseRelativeBidRate] | readonly [BaseRelativeBidRate, BaseRelativeBidRate];
  readonly singleBaseRelativeRate: BaseRelativeBidRate | null;
  readonly basisPeriod: string | null;
  readonly basisObservedThrough: Temporal.Instant | null;
  readonly basisCount: number | null;
}

/**
 * 장부 쓰기는 화면을 막지 않는다. 구현은 실패를 던지지 않고 분류형 로그로만 남긴다 — 장부가 비면 그날 복기가 비지만, 장부 때문에
 * 투찰 화면이 503이 되면 사용자가 금액을 못 본다. 같은 공고·방법·판·금액은 한 줄이고 다시 내보내면 마지막 시각만 바뀐다.
 */
export interface BidDisplayLedger {
  record(input: {
    readonly workspaceId: bigint;
    readonly servedAt: Temporal.Instant;
    readonly entries: readonly BidDisplayEntry[];
  }): Promise<void>;
}

const BOARD_SHOWN_FLOOR_RATE = "90.000";

type Rates = BidDisplayEntry["baseRelativeRates"];

function ratesOf(positions: readonly { readonly baseRelativeRate: BaseRelativeBidRate }[]): Rates | null {
  const [first, second] = positions;
  if (first === undefined) return null;
  return second === undefined ? [first.baseRelativeRate] : [first.baseRelativeRate, second.baseRelativeRate];
}

export function ruleDisplayEntry(
  auctionAttemptId: bigint,
  floorRate: BidRate,
  result: BidPositionResult | null,
  shown: 1 | 2 = 2,
): BidDisplayEntry | null {
  if (result === null || result.state !== "applicable") return null;
  // 넣을 공고 옛 칸과 공고 상세는 1번·2번을 칸에 둔다. 3번 뒤는 더 보기 안의 참고라 장부의 대조 대상이 아니다. 사업장 값 칸은 1순위
  // 하나만 보인다(#827) — 보이지 않은 2번을 남기면 복기가 보이지 않은 값을 대조한다.
  const rates = ratesOf(result.positions.slice(0, shown));
  if (rates === null) return null;
  const basis = result.bidCountBasis;
  return {
    auctionAttemptId,
    supplierPartyId: null,
    method: "national-rule",
    methodVersion: BID_POSITION_RULE.version,
    floorRate,
    baseRelativeRates: rates,
    singleBaseRelativeRate: null,
    basisPeriod: null,
    basisObservedThrough: null,
    basisCount: basis.kind === "observed" ? basis.bidCount : basis.estimatedBidCount,
  };
}

interface MarketBasis {
  readonly version: string;
  readonly window: { readonly fromMonth: string; readonly throughMonth: string };
}

function marketEntry(
  auctionAttemptId: bigint,
  floorRate: BidRate,
  basis: MarketBasis,
  result: MarketPickResult | null,
): BidDisplayEntry | null {
  if (result === null || result.state !== "applicable") return null;
  const rates = ratesOf(result.positions);
  if (rates === null) return null;
  return {
    auctionAttemptId,
    supplierPartyId: null,
    method: "market-pick",
    methodVersion: basis.version,
    floorRate,
    baseRelativeRates: rates,
    singleBaseRelativeRate: result.single.baseRelativeRate,
    basisPeriod: `${basis.window.fromMonth}~${basis.window.throughMonth}`,
    basisObservedThrough: null,
    basisCount: result.marketRounds,
  };
}

function habitEntry(
  auctionAttemptId: bigint,
  floorRate: BidRate,
  version: string,
  result: MorningHabitPickResult | null,
): BidDisplayEntry | null {
  if (result === null || result.state !== "applicable") return null;
  const rates = ratesOf(result.positions);
  if (rates === null) return null;
  return {
    auctionAttemptId,
    supplierPartyId: null,
    method: "morning-habit",
    methodVersion: version,
    floorRate,
    baseRelativeRates: rates,
    singleBaseRelativeRate: result.single.baseRelativeRate,
    basisPeriod: null,
    basisObservedThrough: result.latestSameDayOpenedAt,
    basisCount: result.sameDayRegulars,
  };
}

/**
 * 학습 맞춤 업체 한 곳의 한 장이다. 학습 값은 방법 `learned`, 판은 모형 sha256 앞 12자리, 근거는 학습 단위 달 범위·값 build 계산 시각·
 * 기억 공고 수다. 물러선 값은 실제로 보인 방법(이번 달 맞춤)으로 남긴다 — 장부는 "무엇을 보였나"라 물러선 사실이 그대로 남는다
 * (ADR 0076 결정 9).
 *
 * 같은 워크스페이스 다른 사업장의 값(`others`)은 남기지 않는다. 복기는 공고마다 이번 달 맞춤 줄 하나를 대조하는데, 이 섞인 조합을 같은
 * 방법으로 남기면 워크스페이스 맞춤 줄과 섞여 어느 값을 대조했는지 알 수 없다. 따로 셀 방법 이름은 화면 결정(PDR-0013)과 함께 정한다.
 */
export function learnedDisplayEntry(
  auctionAttemptId: bigint,
  floorRate: BidRate,
  decision: LearnedPickDecision | null,
  firm: LearnedFirmCellRecord | null,
): BidDisplayEntry | null {
  if (decision === null || decision.kind === "off" || firm === null) return null;
  if (firm.state === "learned") {
    return {
      auctionAttemptId,
      supplierPartyId: decision.supplierPartyId,
      method: "learned",
      methodVersion: learnedPickVersion(firm.model.sha256),
      floorRate,
      baseRelativeRates: [firm.position.baseRelativeRate],
      singleBaseRelativeRate: null,
      basisPeriod: `${firm.model.trainingFromMonth}~${firm.model.trainingThroughMonth}`,
      basisObservedThrough: decision.values?.valueBuild?.computedAt ?? null,
      basisCount: firm.memoryRounds,
    };
  }
  if (firm.state !== "fallback") return null;
  const { method, window } = decision.fallback;
  return {
    auctionAttemptId,
    supplierPartyId: decision.supplierPartyId,
    method: "market-pick",
    methodVersion: method.version,
    floorRate,
    baseRelativeRates: [firm.position.baseRelativeRate],
    singleBaseRelativeRate: firm.position.baseRelativeRate,
    basisPeriod: `${window.fromMonth}~${window.throughMonth}`,
    basisObservedThrough: null,
    basisCount: firm.marketRounds,
  };
}

const present = (entry: BidDisplayEntry | null): entry is BidDisplayEntry => entry !== null;

/** 장부 줄을 만드는 데 보는 오늘 투찰 결과의 조각이다. 조립(`get-my-bid-board.ts`)을 import하지 않는다 — 장부를 쓰는 쪽이 조립이라 서로 물린다. */
export type DisplayedBoard =
  | { readonly state: "unconfirmed" }
  | {
    readonly state: "confirmed";
    readonly decision: MarketPickDecision;
    readonly habit: MorningHabitDecision | null;
    readonly learned: LearnedPickDecision | null;
    readonly rows: readonly {
      readonly auction: { readonly auctionAttemptId: bigint; readonly floorRate: BidRate | null };
      readonly rule: BidPositionResult | null;
      readonly market: MarketPickCell | null;
      readonly morningHabit: MorningHabitPickResult | null;
      readonly learnedPick: LearnedPickCellRecord | null;
    }[];
  };

/** 오늘 투찰 한 번이 내보낸 금액이다. 88% 행은 화면이 금액 없이 "직접 판단"만 달아 남기지 않는다(PDR-0008 결정 3). */
export function boardDisplayEntries(record: DisplayedBoard): readonly BidDisplayEntry[] {
  if (record.state !== "confirmed") return [];
  const habitVersion = habitVersionOf(record.habit);
  return record.rows.flatMap((row) => {
    const floorRate = row.auction.floorRate;
    if (floorRate === null || floorRate !== BOARD_SHOWN_FLOOR_RATE) return [];
    const id = row.auction.auctionAttemptId;
    // 학습 맞춤 칸이 있는 줄은 워크스페이스 전체 맞춤 줄을 남기지 않는다. 학습 업체가 물러선 값도 방법이 이번 달 맞춤이라, 둘 다 남기면
    // 한 응답이 한 공고에 맞춤 줄 둘을 같은 시각으로 남겨 복기가 어느 줄을 대조할지 정할 수 없다. 켜진 화면이 그 업체에 보인 것은
    // 학습 칸이고, 다른 사업장 칸을 어떤 방법으로 셀지는 화면 결정(PDR-0013)이 정한다.
    const market = row.learnedPick === null
      ? marketEntry(id, floorRate, marketBasisOf(record.decision), row.market?.result ?? null)
      : null;
    return [
      habitVersion === null ? null : habitEntry(id, floorRate, habitVersion, row.morningHabit),
      market,
      ruleDisplayEntry(id, floorRate, row.rule),
      learnedDisplayEntry(id, floorRate, record.learned, row.learnedPick?.firm ?? null),
    ].filter(present);
  });
}

/** 공고 상세 한 번이 내보낸 금액이다. */
export function positionDisplayEntries(record: AuctionBidPositionRecord): readonly BidDisplayEntry[] {
  const { floorRate } = record;
  if (floorRate === null) return [];
  const id: bigint = record.auctionId;
  return [
    record.morningHabit === null ? null : habitEntry(id, floorRate, record.morningHabit.method.version, record.morningHabit.result),
    marketEntry(id, floorRate, { version: record.marketPick.method.version, window: record.marketPick.window }, record.marketPick.result),
    ruleDisplayEntry(id, floorRate, record.result),
  ].filter(present);
}

function habitVersionOf(habit: MorningHabitDecision | null): string | null {
  return habit === null ? null : habit.method.version;
}

function marketBasisOf(decision: MarketPickDecision): MarketBasis {
  return { version: decision.method.version, window: decision.window };
}

/**
 * 장부 실패를 삼키고 알리는 감싸개다. use case는 장부가 던지지 않는다고 믿고 기다리기만 한다 — 장부 때문에 투찰 화면이 실패하면 안 된다.
 */
export class QuietBidDisplayLedger implements BidDisplayLedger {
  constructor(
    private readonly inner: BidDisplayLedger,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  async record(input: Parameters<BidDisplayLedger["record"]>[0]): Promise<void> {
    if (input.entries.length === 0) return;
    try {
      await this.inner.record(input);
    } catch (error) {
      this.onFailure(error);
    }
  }
}

/** 장부가 없는 조립(시험·도구)에서 쓴다. */
export const NO_BID_DISPLAY_LEDGER: BidDisplayLedger = { record: async () => undefined };
