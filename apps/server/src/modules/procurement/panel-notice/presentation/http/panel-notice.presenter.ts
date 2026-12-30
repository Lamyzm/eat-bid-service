/** @module 책임: 패널 공고 기록 record를 공개 V1 응답으로 직렬화하는 순수 presenter다(#1389). */
import { moneyCodec, type MyPanelNoticeV1Response } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { z } from "zod";

import { bidRateWire, bigintText, instantText } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import { splitCalculationVersion } from "../../../shared/value-split/application/account-replay-values";
import { PANEL_NOTICE_CALCULATION_VERSION } from "../../application/get-my-panel-notice";
import type { MyPanelNoticeRecord, OpenedPanelNotice, PanelNoticeBase, PanelNoticeFirm } from "../../application/panel-notice-record";

type NoticeWire = Pick<Extract<MyPanelNoticeV1Response, { state: "open" }>, "auction" | "pastAwards" | "meta">;

const instantOrNull = (instant: Temporal.Instant | null) => (instant === null ? null : instantText(instant));
const firmWire = (firm: PanelNoticeFirm | null) => (firm === null ? null : { name: firm.name, value: valueWire(firm.value) });

function noticeWire(record: PanelNoticeBase, opened: Pick<OpenedPanelNotice, "replayBuildId" | "splitRule"> | null): NoticeWire {
  const { auction, pastAwards } = record;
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
      })),
    },
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: splitCalculationVersion(PANEL_NOTICE_CALCULATION_VERSION, opened?.splitRule ?? null),
      roundSummaryBuildId: record.roundSummaryBuildId === null ? null : bigintText(record.roundSummaryBuildId),
      replayBuildId: opened === null || opened.replayBuildId === null ? null : bigintText(opened.replayBuildId),
    },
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
