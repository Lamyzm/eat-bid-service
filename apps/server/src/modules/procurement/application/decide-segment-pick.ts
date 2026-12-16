/**
 * @module 책임: 업체 하나와 대상 공고 묶음에 대해 값 모델 V6의 공고별 배수·금액을 한 읽기 스냅샷에서 계산하는 내부 use case를 소유한다.
 *
 * 고객에게 나가는 값을 정하지 않는다. 고객 값은 `decide-business-value.ts`의 K2 → B0 → 전국 규칙 그대로이고(ADR 0118), 이 계산은
 * 업체·달 성적(값 일 M3)과 선정(M4)이 읽을 재료다(ADR 0122). 그래서 공개 계약·화면·확장 어디에도 잇지 않는다.
 */
import type { BidRate, Clock, Money } from "@eatbid/domain";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { positionAmount } from "../domain/bid-position-rule";
import { kstMonthOf, type KstMonth } from "../domain/kst-month";
import { MARKET_POSITION_PICK } from "../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../domain/planned-ratio-distribution-table";
import { pickSegmentMultiples, type ParticipationTable, type SegmentPick, type SegmentRound } from "../domain/segment-position-pick";
import { SEGMENT_POSITION_PICK } from "../domain/segment-position-pick-table";
import { marketPickOpenedRange, marketPickWindowOf, type MarketPickWindow } from "./decide-market-pick";
import type { FirmMarketRound } from "./market-round-reader";
import type { SegmentMarketReader, SegmentTarget } from "./segment-market-reader";

export type SegmentTargetNotApplicableReason = "auction-not-found" | "floor-rate-unobserved" | "floor-rate-outside-market-pick"
  | "base-amount-unobserved";

export type SegmentTargetValue =
  | { readonly auctionAttemptId: bigint; readonly state: "picked"; readonly pick: SegmentPick; readonly amount: Money }
  | { readonly auctionAttemptId: bigint; readonly state: "not-applicable"; readonly reason: SegmentTargetNotApplicableReason };

export type SegmentPickDecision =
  | {
    readonly kind: "picked";
    readonly window: MarketPickWindow;
    readonly firmRounds: number;
    readonly marketRounds: number;
    readonly values: readonly SegmentTargetValue[];
  }
  | {
    readonly kind: "not-applicable";
    readonly window: MarketPickWindow;
    readonly reason: "firm-rounds-below-minimum" | "market-participation-empty";
    readonly firmRounds: number;
  };

/**
 * 업체 공고·시장 집계·대상 특징을 한 스냅샷에서 읽는다. 셋이 다른 시점을 보면 방금 투영된 공고가 한쪽에만 들어가 칸 이름표가 흔들린다.
 * 창은 B0와 같은 직전 석 달 KST 개찰 달이고 양끝은 주입된 clock으로 정한다(AGENTS 17). 최소 공고 수(70)도 B0와 같다 — 실험실 V6는
 * B0가 값을 낼 때만 값을 냈다.
 */
export class DecideSegmentPick {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: SegmentMarketReader,
    private readonly clock: Clock,
  ) {}

  async decide(input: {
    readonly supplierPartyId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
    /** 지난 달을 그 달 기준 창으로 다시 매길 때 준다(성적 매기기). 주지 않으면 지금 KST 달이다. */
    readonly month?: KstMonth;
  }): Promise<SegmentPickDecision> {
    const window = marketPickWindowOf(input.month ?? kstMonthOf(this.clock.now()));
    const query = { floorRate: MARKET_POSITION_PICK.floorRate as BidRate, ...marketPickOpenedRange(window) };
    const read = await this.snapshot.run(async (snapshot) => ({
      rounds: await this.reader.findFirmRounds(snapshot, { ...query, supplierPartyId: input.supplierPartyId }),
      participation: await this.reader.findParticipation(snapshot, query),
      targets: await this.reader.findTargets(snapshot, input.auctionAttemptIds),
    }));
    return pickOf(window, read.rounds, read.participation, read.targets, input.auctionAttemptIds);
  }

  /**
   * 업체 묶음의 V6를 이미 읽은 업체 시장 회차(B0 묶음 읽기, ADR 0124)로 고른다. 대상 공고 특징과 시장 참여 수 집계만 한 번 읽는다 — 업체마다
   * 자기 공고를 다시 읽으면 넣을 공고 한 요청이 업체 수만큼 무거워진다(ADR 0125). 회차는 (개찰 KST 달, 공고 번호) 순으로 다시 세운다.
   */
  async decideFromRounds(input: {
    readonly roundsByFirm: ReadonlyMap<bigint, readonly FirmMarketRound[]>;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<ReadonlyMap<bigint, SegmentPickDecision>> {
    const window = marketPickWindowOf(kstMonthOf(this.clock.now()));
    const query = { floorRate: MARKET_POSITION_PICK.floorRate as BidRate, ...marketPickOpenedRange(window) };
    const read = await this.snapshot.run(async (snapshot) => ({
      participation: await this.reader.findParticipation(snapshot, query),
      targets: await this.reader.findTargets(snapshot, input.auctionAttemptIds),
    }));
    return new Map([...input.roundsByFirm].map(([firm, rounds]) => {
      const ordered = [...rounds].sort((left, right) =>
        left.openedMonthKst < right.openedMonthKst ? -1 : left.openedMonthKst > right.openedMonthKst ? 1
          : left.auctionAttemptId < right.auctionAttemptId ? -1 : left.auctionAttemptId > right.auctionAttemptId ? 1 : 0);
      return [firm, pickOf(window, ordered, read.participation, read.targets, input.auctionAttemptIds)] as const;
    }));
  }
}

function pickOf(
  window: MarketPickWindow,
  rounds: readonly SegmentRound[],
  participation: ParticipationTable,
  targets: readonly SegmentTarget[],
  auctionAttemptIds: readonly bigint[],
): SegmentPickDecision {
    const read = { rounds, participation, targets };
    const input = { auctionAttemptIds };
    const firmRounds = read.rounds.length;
    if (firmRounds < MARKET_POSITION_PICK.minimumRounds) {
      return { kind: "not-applicable", window, reason: "firm-rounds-below-minimum", firmRounds };
    }
    if (read.participation.overall.rounds === 0) {
      return { kind: "not-applicable", window, reason: "market-participation-empty", firmRounds };
    }

    const found = new Map(read.targets.map((target) => [target.auctionAttemptId, target]));
    const eligible = read.targets.filter((target) =>
      target.floorRate === MARKET_POSITION_PICK.floorRate && target.baseAmount !== null);
    const picks = pickSegmentMultiples({
      rounds: read.rounds,
      targets: eligible.map((target) => target.traits),
      participation: read.participation,
      method: SEGMENT_POSITION_PICK,
      candidates: MARKET_POSITION_PICK.candidates,
      distribution: PLANNED_RATIO_DISTRIBUTION,
    });
    const picked = new Map(eligible.map((target, index) => [target.auctionAttemptId, picks[index]!]));

    const values = input.auctionAttemptIds.map((auctionAttemptId): SegmentTargetValue => {
      const target = found.get(auctionAttemptId);
      const notApplicable = (reason: SegmentTargetNotApplicableReason): SegmentTargetValue =>
        ({ auctionAttemptId, state: "not-applicable", reason });
      if (target === undefined) return notApplicable("auction-not-found");
      if (target.floorRate === null) return notApplicable("floor-rate-unobserved");
      if (target.floorRate !== MARKET_POSITION_PICK.floorRate) return notApplicable("floor-rate-outside-market-pick");
      if (target.baseAmount === null) return notApplicable("base-amount-unobserved");
      const pick = picked.get(auctionAttemptId)!;
      return {
        auctionAttemptId, state: "picked", pick,
        amount: positionAmount(target.baseAmount, target.floorRate, pick.multiple),
      };
    });
    return { kind: "picked", window, firmRounds, marketRounds: read.participation.overall.rounds, values };
}
