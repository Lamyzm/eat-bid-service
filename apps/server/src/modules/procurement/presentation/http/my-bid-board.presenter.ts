/** @module 책임: 오늘 투찰 application record를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import {
  moneyCodec,
  type BidBoardAmountAccessWire,
  type BidBoardMarketCellWire,
  type BidBoardMarketPickWire,
  type BidBoardRowWire,
  type MyBidBoardV1Response,
} from "@eatbid/contracts";
import { z } from "zod";

import { bidRateWire, bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { AuctionAmountAccess } from "../../../entitlement/application/auction-amount-access";
import type { MarketPickCell, MarketPickDecision } from "../../application/decide-market-pick";
import type { MyBidBoardRecord, MyBidBoardRowRecord } from "../../application/get-my-bid-board";
import { BID_POSITION_RULE } from "../../domain/bid-position-rule";
import { businessCellWire, cellWire } from "./bid-board-cell.presenter";
import { businessValueWire } from "./business-bid-value.presenter";
import { learnedFirmCellWire, learnedPickHeadWire } from "./learned-pick.presenter";
import { marketPositionWire, morningHabitCellWire, morningHabitMethodWire, ruleResultWire } from "./auction-bid-position.presenter";
import { supplierFirmWire } from "./operator-firm.presenter";
import { businessValueModelsWire } from "./value-models.presenter";

function marketPickHeadWire(decision: MarketPickDecision): BidBoardMarketPickWire {
  const { method, window } = decision;
  return {
    version: method.version,
    windowMonths: method.windowMonths,
    minimumRounds: method.minimumRounds,
    window: { fromMonth: window.fromMonth, throughMonth: window.throughMonth },
    state: decision.kind,
    reasons: decision.kind === "not-applicable" ? [...decision.reasons] : [],
    marketRounds: decision.marketRounds,
    linkedBusinesses: decision.kind === "picked" ? decision.linkedBusinesses : 0,
    evidence: method.evidence.map((entry) => ({ ...entry })),
  };
}

function marketCellWire(market: MarketPickCell): BidBoardMarketCellWire {
  return market.result.state === "not-applicable"
    ? { state: "not-applicable", reasons: [...market.result.reasons] }
    : {
      state: "applicable",
      positions: market.result.positions.map(marketPositionWire),
      single: marketPositionWire(market.result.single),
      spares: market.spares.map((spare) => ({ ...marketPositionWire(spare), order: spare.order })),
    };
}

/** 자리 밖은 옛 낱말 `no-seat`로 낸다. 배포된 web이 strict enum으로 읽어 새 까닭을 내보내면 응답을 통째로 거부한다(ADR 0155 결정 4). */
function amountAccessWire(access: AuctionAmountAccess): BidBoardAmountAccessWire {
  if (access.kind === "granted") return { state: "granted" };
  return { state: "withheld", reason: access.reason === "out-of-seat" ? "no-seat" : access.reason };
}

interface RowIncludes {
  readonly morningHabit: boolean;
  readonly learnedPick: boolean;
  readonly amountAccess: boolean;
  readonly notOpened: boolean;
}

/**
 * 아침 갱신·학습 맞춤·배정 판정을 요청했을 때만 행에 그 칸을 싣는다. 요청하지 않았으면 key가 없어야 옛 web이 응답을 거부하지 않는다.
 */
function rowWire(row: MyBidBoardRowRecord, include: RowIncludes): BidBoardRowWire {
  const { auction, market } = row;
  return {
    auctionId: bigintText(auction.auctionAttemptId),
    closesAt: instantText(auction.closesAt),
    organizationLabel: auction.organization?.label ?? null,
    title: auction.title,
    itemLabel: auction.itemLabel,
    displayBidNo: auction.displayBidNo,
    baseAmount: auction.baseAmount === null ? null : z.encode(moneyCodec, auction.baseAmount),
    floorRate: bidRateWire(auction.floorRate),
    bidCount: auction.bidCount,
    observedAt: instantText(auction.observedAt),
    rule: row.rule === null ? null : ruleResultWire(row.rule),
    market: market === null ? null : marketCellWire(market),
    ...(include.morningHabit
      ? { morningHabit: row.morningHabit === null ? null : morningHabitCellWire(row.morningHabit) }
      : {}),
    ...(include.learnedPick
      ? {
        learnedPick: row.learnedPick === null ? null : {
          firm: learnedFirmCellWire(row.learnedPick.firm),
          // 계정 안 다른 사업장의 조율 값은 #827에서 걷었다. 계약 칸은 옛 클라이언트를 위해 남기고 늘 null이다.
          others: null,
        },
      }
      : {}),
    ...(include.amountAccess
      ? { amountAccess: row.amountAccess === null ? null : amountAccessWire(row.amountAccess) }
      : {}),
    // 요청했을 때만 key를 싣는다(#533). 둘러보기 줄은 늘 null이라 key가 없다.
    ...(row.businessValues === null
      ? {}
      : {
        businessValues: row.businessValues.map((entry) => ({
          registeredBusinessId: bigintText(entry.registeredBusinessId),
          value: businessValueWire(entry.value),
        })),
      }),
    // `include=business-cells`일 때만 key를 싣는다(#919).
    ...(row.businessCells === null ? {} : { businessCells: row.businessCells.map((entry) => businessCellWire(entry, include.notOpened)) }),
    // 둘러보기에서 `include=firm-cell`일 때만 key를 싣는다(#963).
    ...(row.firmCell === null ? {} : { firmCell: cellWire(row.firmCell) }),
    // `include=value-models`일 때만 key를 싣는다(ADR 0124).
    ...(row.valueModels === undefined ? {} : { valueModels: row.valueModels.map(businessValueModelsWire) }),
    // `include=external-bid-id`일 때만 key를 싣는다(#1446).
    ...(auction.externalBidId === undefined ? {} : { externalBidId: auction.externalBidId }),
  };
}

export function toMyBidBoardResponse(record: MyBidBoardRecord, showsNotOpened: boolean): MyBidBoardV1Response {
  if (record.state === "unconfirmed") {
    return { regionPreference: "unconfirmed", asOf: instantText(record.asOf), rows: [] };
  }
  return {
    regionPreference: "confirmed",
    asOf: instantText(record.asOf),
    closesBeforeDate: record.closesBeforeDate,
    rule: {
      version: BID_POSITION_RULE.version,
      trainedThrough: BID_POSITION_RULE.trainedThrough,
      validatedFrom: BID_POSITION_RULE.validatedFrom,
      validatedThrough: BID_POSITION_RULE.validatedThrough,
    },
    marketPick: marketPickHeadWire(record.decision),
    ...(record.habit === null ? {} : { morningHabit: morningHabitMethodWire(record.habit.method, record.habit.decidedAt) }),
    // 둘러보기일 때만 key를 싣는다. 기본 화면 응답에 key가 생기면 배포 중 옛 web이 strict 응답 검증으로 거부한다.
    ...(record.browse === null ? {} : {
      browse: {
        firm: supplierFirmWire(record.browse),
        eligibilityAreas: record.browse.market.areas.map((entry) => codeReferenceWire(entry.area)),
      },
    }),
    // 사업장 지역으로 골랐을 때만 key를 싣는다(#419). 옛 web이 strict 응답 검증으로 거부하지 않게 한다.
    ...(record.businessAreas === null ? {} : {
      businessAreas: record.businessAreas.map((business) => ({
        registeredBusinessId: bigintText(business.registeredBusinessId),
        source: business.source,
        eligibilityAreas: business.areas.map((area) => codeReferenceWire(area)),
      })),
    }),
    // 학습 맞춤 머리와 칸은 요청했을 때만 싣는다. 이 key를 모르는 옛 web이 strict 응답 검증으로 거부하지 않게 한다(ADR 0076 결정 6).
    ...(record.learned === null ? {} : { learnedPick: learnedPickHeadWire(record.learned, record.rows) }),
    rows: record.rows.map((row) => rowWire(row, {
      morningHabit: record.habit !== null,
      learnedPick: record.learned !== null,
      amountAccess: record.amountAccessRequested,
      notOpened: showsNotOpened,
    })),
    truncated: record.truncated,
    // 쪽 나눔을 요청했을 때만 key를 싣는다(#919). 옛 web이 strict 응답 검증으로 거부하지 않게 한다.
    ...(record.page === null ? {} : {
      page: {
        nextCursor: record.page.nextCursor === null ? null : bigintText(record.page.nextCursor),
        openAuctionBuildId: record.page.openAuctionBuildId === null ? null : bigintText(record.page.openAuctionBuildId),
        valueLedgerAt: instantText(record.page.valueLedgerAt),
      },
    }),
  };
}
