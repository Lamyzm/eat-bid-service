/** @module 책임: 패널 공고 기록 record를 공개 V1 응답으로 직렬화하는 순수 presenter다(#1389). */
import { moneyCodec, type MyPanelNoticeV1Response, type PanelRecentYearWire } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { z } from "zod";

import { bidRateWire, bigintText, instantText } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import { figuresWire } from "../../../presentation/http/my-result-periods.presenter";
import { splitCalculationVersion } from "../../../shared/value-split/application/account-replay-values";
import { PANEL_NOTICE_CALCULATION_VERSION } from "../../application/get-my-panel-notice";
import type { MyBusinessesOnNotice, PanelRecentYear } from "../../application/panel-notice-extras";
import type { MyPanelNoticeRecord, OpenedPanelNotice, PanelNoticeBase, PanelNoticeFirm } from "../../application/panel-notice-record";
import type { PastAwardRecord } from "../../application/past-awards";

type NoticeWire = Omit<Extract<MyPanelNoticeV1Response, { state: "open" }>, "state">;

const instantOrNull = (instant: Temporal.Instant | null) => (instant === null ? null : instantText(instant));
const firmWire = (firm: PanelNoticeFirm | null) => (firm === null ? null : { name: firm.name, value: valueWire(firm.value) });

const idOrNull = (id: bigint | null) => (id === null ? null : bigintText(id));

function wonBusinessOf({ winnerPartyId }: PastAwardRecord, { businessByParty }: MyBusinessesOnNotice): bigint | null {
  return winnerPartyId === null ? null : businessByParty.get(winnerPartyId) ?? null;
}

function recentYearWire({ asOf, linked, total, months, comparedWon, ...lineage }: PanelRecentYear): PanelRecentYearWire {
  return {
    linked,
    total: { fromMonth: total.fromMonth, throughMonth: total.throughMonth, figures: figuresWire(total.figures) },
    months: months.map(({ month, figures }) => ({ month, figures: figuresWire(figures) })),
    ...(comparedWon === null ? {} : { comparedWon }),
    meta: {
      asOf: instantText(asOf),
      calculationVersion: lineage.calculationVersion,
      roundSummaryBuildId: idOrNull(lineage.roundSummaryBuildId),
      replayBuildId: idOrNull(lineage.replayBuildId),
    },
  };
}

/** 덧붙인 칸은 record에 있을 때만 key를 만든다. 배포된 확장은 모르는 key가 하나만 있어도 응답을 버린다(#1556). */
function noticeWire(record: PanelNoticeBase, opened: Pick<OpenedPanelNotice, "replayBuildId" | "splitRule"> | null): NoticeWire {
  const { auction, pastAwards, myBusinesses, recentYear } = record;
  return {
    auction: {
      auctionId: bigintText(BigInt(auction.auctionId)),
      organizationLabel: auction.organization?.name ?? null,
      title: auction.title,
      baseAmount: z.encode(moneyCodec, auction.baseAmount),
      floorRate: bidRateWire(auction.terms?.floorRate ?? null),
      closesAt: instantOrNull(auction.deadlineAt),
      openedAt: instantOrNull(auction.openedAt),
    },
    pastAwards: pastAwards === null ? null : {
      openedFrom: instantText(pastAwards.openedFrom),
      openedBefore: instantText(pastAwards.openedBefore),
      rows: pastAwards.rows.map((row) => ({
        auctionId: bigintText(row.auctionAttemptId),
        openedAt: instantText(row.openedAt),
        winnerName: row.winnerName,
        value: valueWire(row.value),
        ...(myBusinesses === undefined ? {} : { wonBusinessId: idOrNull(wonBusinessOf(row, myBusinesses)) }),
      })),
    },
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: splitCalculationVersion(PANEL_NOTICE_CALCULATION_VERSION, opened?.splitRule ?? null),
      roundSummaryBuildId: idOrNull(record.roundSummaryBuildId),
      replayBuildId: idOrNull(opened?.replayBuildId ?? null),
    },
    ...(record.pass === undefined ? {} : { pass: record.pass }),
    ...(myBusinesses === undefined ? {} : { enteredBusinessIds: myBusinesses.enteredBusinessIds.map((id) => bigintText(id)) }),
    ...(recentYear === undefined ? {} : { recentYear: recentYearWire(recentYear) }),
    ...(record.itemLabel === undefined ? {} : { itemLabel: record.itemLabel }),
  };
}

export function toMyPanelNoticeResponse(record: MyPanelNoticeRecord): MyPanelNoticeV1Response {
  switch (record.state) {
    case "no-pass":
    case "auction-not-found":
      return { state: record.state };
    case "cancelled":
    case "open":
      return { state: record.state, ...noticeWire(record, null) };
    case "waiting":
      return {
        state: "waiting",
        ...noticeWire(record, null),
        rosterExpectedAt: instantOrNull(record.rosterExpectedAt),
        bid: valueWire(record.bid),
        eatbid: record.eatbid.state === "none" ? record.eatbid : { ...record.eatbid, value: valueWire(record.eatbid.value) },
      };
    case "opened":
      return {
        state: "opened",
        ...noticeWire(record, record),
        outcome: record.outcome,
        floor: valueWire(record.floor),
        bidderCount: record.bidderCount,
        belowFloorCount: record.belowFloorCount,
        own: record.own === null ? null : { ...record.own, value: valueWire(record.own.value) },
        winner: firmWire(record.winner),
        runnerUp: firmWire(record.runnerUp),
        eatbid: record.eatbid.state === "none" ? record.eatbid : { ...record.eatbid, value: valueWire(record.eatbid.value) },
      };
  }
}
