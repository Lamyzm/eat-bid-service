/** @module 책임: 홈 집계 record를 공개 V2 응답으로 옮긴다. 숫자·기간·새 결과는 use case가 정한 그대로 싣고 다시 셈하지 않는다. */
import { moneyCodec, type MyHomeReplayFiguresWire, type MyHomeRowWire, type MyHomeV2Response, type MyResultFiguresWire } from "@eatbid/contracts";
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";
import { z } from "zod";

import { bigintText, codeReferenceWire, collectedIfAsked, instantText } from "../../../../platform/http/wire";
import type { MyHomeRecord } from "../../application/get-my-home";
import type { MyHomeRowRecord } from "../../application/my-home-rows";
import type { ResultReplayComparison } from "../../application/replay-comparison";
import type { ResultFigures } from "../../application/result-period-tally";
import { replayWire, valueWire } from "./auction-ledger.presenter";

/** 홈은 낙찰 금액을 묻지 않는다. 셈이 금액을 실어도 응답에 내지 않는다 — 원시 금액 객체가 wire로 새지 않게 한다. */
function figuresWire(figures: ResultFigures): MyResultFiguresWire {
  const { wonAmount: _wonAmount, ...counts } = figures;
  return { ...counts, replay: { ...figures.replay } };
}

const ZERO_WON = krw(canonicalDecimal("0.00", 2));

const moneyWire = (money: Money) => z.encode(moneyCodec, money);

/** 견준 공고가 없는 달은 0건·0원이다 — 화면은 `compared` 0으로 그 달 막대를 그리지 않는다. */
function replayFiguresWire(comparison: ResultReplayComparison | null): MyHomeReplayFiguresWire {
  const value = comparison ?? {
    compared: 0, won: 0, wonAmount: ZERO_WON, replayWon: 0, replayAmount: ZERO_WON, missed: 0, replayWonMissed: 0, replayAmountMissed: ZERO_WON,
  };
  return {
    compared: value.compared,
    won: value.won,
    wonAmount: moneyWire(value.wonAmount),
    replayWon: value.replayWon,
    replayAmount: moneyWire(value.replayAmount),
    missed: value.missed,
    replayWonMissed: value.replayWonMissed,
    replayAmountMissed: moneyWire(value.replayAmountMissed),
  };
}

function organizationWire(row: Pick<MyHomeRowRecord, "organizationId" | "organizationLabel">): MyHomeRowWire["organization"] {
  return { organizationId: bigintText(row.organizationId), label: row.organizationLabel };
}

export function homeRowWire(row: MyHomeRowRecord): MyHomeRowWire {
  const { state } = row;
  return {
    auctionId: bigintText(row.auctionAttemptId),
    businessId: bigintText(row.registeredBusinessId),
    openedAt: instantText(row.openedAt),
    organization: organizationWire(row),
    title: row.title,
    itemLabel: row.itemLabel,
    state: state.kind === "before-opening"
      ? {
        kind: "before-opening",
        submitted: valueWire(state.submitted),
        listedBidCount: state.listedBidCount === null
          ? null
          : { count: state.listedBidCount.count, observedAt: instantText(state.listedBidCount.observedAt) },
      }
      : {
        kind: "opened",
        result: state.result,
        own: state.own === null ? null : { value: valueWire(state.own.value), belowFloor: state.own.belowFloor, won: state.own.won },
        rank: state.rank === null ? null : { rank: state.rank.rank, of: state.rank.of },
        outcome: state.outcome.state === "awarded" ? { state: "awarded", winning: valueWire(state.outcome.winning) } : { state: state.outcome.state },
        floor: valueWire(state.floor),
        winner: state.winner === null ? null : { supplierPartyId: bigintText(state.winner.supplierPartyId), name: state.winner.label },
        replay: replayWire(state.replay),
        publishedAt: instantText(state.publishedAt),
      },
  };
}

/** `collected`가 참이면 회차 요약 숫자가 담은 결과 수집의 범위를 근거에 싣는다(`include=collected`, ADR 0140). */
export function toMyHomeResponse(record: MyHomeRecord, wire: { readonly collected?: boolean } = {}): MyHomeV2Response {
  const { situation, openingDay, thisMonth, replayWins } = record;
  const span = replayWins.span;
  return {
    today: record.today,
    month: record.month,
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      extensionConnectedAt: instantText(business.extensionConnectedAt),
    })),
    situation: situation.kind === "new-results"
      ? {
        kind: "new-results",
        total: situation.total,
        seenThrough: instantText(situation.seenThrough),
        latestPublishedAt: instantText(situation.latestPublishedAt),
        rows: situation.rows.map(homeRowWire),
      }
      : { kind: situation.kind },
    openingDay: openingDay === null
      ? { kind: "none" }
      : {
        kind: "rows",
        day: openingDay.day,
        today: openingDay.today,
        auctionCount: openingDay.auctionCount,
        resulted: openingDay.resulted,
        rosterPending: openingDay.rosterPending,
        beforeOpening: openingDay.beforeOpening,
        hours: openingDay.hours.map((hour) => ({ ...hour })),
        next: openingDay.next === null
          ? null
          : { openedAt: instantText(openingDay.next.openedAt), day: openingDay.next.day, auctionCount: openingDay.next.auctionCount },
        rows: openingDay.rows.map(homeRowWire),
      },
    thisMonth: thisMonth === null
      ? { kind: "empty", month: record.month }
      : {
        kind: "rows",
        month: record.month,
        figures: figuresWire(thisMonth.figures),
        days: thisMonth.days.map(({ day, figures }) => ({ day, figures: figuresWire(figures) })),
        total: thisMonth.total,
        rows: thisMonth.rows.map(homeRowWire),
      },
    replayWins: replayWins.comparison === null
      ? { kind: "no-replay", fromMonth: span.fromMonth, throughMonth: span.throughMonth }
      : {
        kind: "counted",
        fromMonth: span.fromMonth,
        throughMonth: span.throughMonth,
        figures: replayFiguresWire(replayWins.comparison),
        months: replayWins.months.map(({ month, comparison }) => ({ month, figures: replayFiguresWire(comparison) })),
      },
    ...(record.region === undefined ? {} : {
      region: record.region === null
        ? null
        : { sido: codeReferenceWire(record.region.sido), auctionCount: record.region.auctionCount, countedAuctions: record.region.countedAuctions },
    }),
    ...(record.closingToday === undefined ? {} : {
      closingToday: record.closingToday.map(({ row, closesAt }) => ({ ...homeRowWire(row), closesAt: instantText(closesAt) })),
    }),
    basis: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummary?.buildId ?? null),
      ...collectedIfAsked(wire.collected, record.roundSummary),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
  };
}
