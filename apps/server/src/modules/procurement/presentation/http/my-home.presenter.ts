/** @module 책임: 홈 집계 record를 공개 V1 응답으로 옮긴다. 숫자·기간·상황은 use case가 정한 그대로 싣고 다시 셈하지 않는다. */
import type { MyHomeRowWire, MyHomeV1Response, MyResultFiguresWire } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyHomeRecord } from "../../application/get-my-home";
import type { MyHomeClosingSoonRecord } from "../../application/my-home-closing";
import type { MyHomeRowRecord } from "../../application/my-home-rows";
import type { ResultFigures } from "../../application/result-period-tally";
import { replayWire, valueWire } from "./auction-ledger.presenter";

function figuresWire(figures: ResultFigures): MyResultFiguresWire {
  return { ...figures, replay: { ...figures.replay } };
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
    state: state.kind === "before-opening"
      ? { kind: "before-opening" }
      : {
        kind: "opened",
        result: state.result,
        own: state.own === null ? null : { value: valueWire(state.own.value), belowFloor: state.own.belowFloor, won: state.own.won },
        rank: state.rank === null ? null : { rank: state.rank.rank, of: state.rank.of },
        outcome: state.outcome.state === "awarded" ? { state: "awarded", winning: valueWire(state.outcome.winning) } : { state: state.outcome.state },
        replay: replayWire(state.replay),
        publishedAt: instantText(state.publishedAt),
      },
  };
}

function closingWire(closing: MyHomeClosingSoonRecord): MyHomeV1Response["closingSoon"] {
  if (closing.kind === "no-areas") return { kind: "no-areas" };
  if (closing.kind === "empty") return { kind: "empty", closesBeforeDate: closing.closesBeforeDate };
  return {
    kind: "rows",
    closesBeforeDate: closing.closesBeforeDate,
    total: closing.total,
    truncated: closing.truncated,
    rows: closing.rows.map(({ auction, closesAt, closesOn, daysLeft, businessIds }) => ({
      auctionId: bigintText(auction.auctionAttemptId),
      organization: auction.organization === null
        ? null
        : { organizationId: bigintText(auction.organization.organizationId), label: auction.organization.label },
      title: auction.title,
      itemLabel: auction.itemLabel,
      closesAt: instantText(closesAt),
      closesOn,
      daysLeft,
      businessIds: businessIds.map((id) => bigintText(id)),
    })),
  };
}

export function toMyHomeResponse(record: MyHomeRecord): MyHomeV1Response {
  const { situation, nextOpening, todayOpenings, evidence, thisMonth, replayWins, monthly, closingSoon } = record;
  const span = replayWins.span;
  return {
    today: record.today,
    month: record.month,
    businesses: record.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), linked: business.linked })),
    situation: situation.kind === "new-results"
      ? { kind: "new-results", total: situation.total, latestPublishedAt: instantText(situation.latestPublishedAt), rows: situation.rows.map(homeRowWire) }
      : { kind: situation.kind },
    nextOpening: nextOpening === null
      ? { kind: "none" }
      : {
        kind: "scheduled",
        openedAt: instantText(nextOpening.openedAt),
        day: nextOpening.day,
        today: nextOpening.today,
        auctionCount: nextOpening.auctionCount,
        representative: { auctionId: bigintText(nextOpening.representative.auctionAttemptId), organization: organizationWire(nextOpening.representative) },
      },
    todayOpenings: todayOpenings === null
      ? { kind: "empty" }
      : {
        kind: "rows",
        total: todayOpenings.total,
        resulted: todayOpenings.resulted,
        rosterPending: todayOpenings.rosterPending,
        beforeOpening: todayOpenings.beforeOpening,
        businesses: todayOpenings.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), total: business.total })),
        rows: todayOpenings.rows.map(homeRowWire),
      },
    evidence: evidence === null
      ? { kind: "no-rounds" }
      : {
        kind: "counted",
        fromMonth: evidence.span.fromMonth,
        throughMonth: evidence.span.throughMonth,
        figures: figuresWire(evidence.figures),
        businesses: evidence.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), figures: figuresWire(business.figures) })),
      },
    thisMonth: thisMonth === null
      ? { kind: "empty", month: record.month }
      : { kind: "rows", month: record.month, total: thisMonth.total, days: [...thisMonth.days], rows: thisMonth.rows.map(homeRowWire) },
    closingSoon: closingWire(closingSoon),
    replayWins: replayWins.wins === null
      ? { kind: "no-replay", fromMonth: span.fromMonth, throughMonth: span.throughMonth }
      : {
        kind: "rows",
        fromMonth: span.fromMonth,
        throughMonth: span.throughMonth,
        total: replayWins.wins.total,
        closest: replayWins.wins.closest === null
          ? null
          : {
            auctionId: bigintText(replayWins.wins.closest.auctionAttemptId),
            businessId: bigintText(replayWins.wins.closest.registeredBusinessId),
            gap: { value: replayWins.wins.closest.gap, unit: "percentage-points" },
          },
        rows: replayWins.wins.rows.map(homeRowWire),
      },
    monthly: monthly === null
      ? { kind: "no-rounds" }
      : { kind: "counted", months: monthly.map(({ month, figures }) => ({ month, figures: figuresWire(figures) })) },
    eligibilityAreaIds: record.eligibilityAreaIds.map((id) => bigintText(id)),
    basis: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null ? null : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
      openAuctionBuildId: closingSoon.kind === "no-areas" ? null : bigintText(closingSoon.openAuctionBuildId),
    },
  };
}
