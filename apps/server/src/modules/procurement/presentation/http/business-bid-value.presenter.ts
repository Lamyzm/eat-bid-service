/**
 * @module 책임: 사업장 하나·eaT 공고 하나 값 application record와 넣을 공고의 사업장 값 칸 record를 공개 V1 응답으로 직렬화하는 순수
 * presenter다. 값 칸을 모르는 옛 확장을 위해 같은 판정을 옛 갈래로 옮기는 일도 여기서 한다(#533).
 */
import type {
  BidBoardLearnedFirmCellWire,
  BusinessBidValueAuctionWire,
  BusinessBidValueV1Response,
  BusinessValueWire,
} from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { BusinessValueRecord } from "../../application/decide-business-value";
import type { BusinessBidValueRecord } from "../../application/get-business-bid-value";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { learnedFirmCellWire, learnedPositionWire } from "./learned-pick.presenter";

/** 응답에 더 실을 것이다. 요청하지 않은 칸은 key째 빼 옛 확장·web이 모르는 key를 받지 않게 한다. */
type BusinessBidValueInclude = { readonly businessValue: boolean; readonly auctionContext: boolean };

function auctionWire(auction: OpenAuctionRecord, include: BusinessBidValueInclude): BusinessBidValueAuctionWire {
  return {
    auctionId: bigintText(auction.auctionAttemptId),
    displayBidNo: auction.displayBidNo,
    organizationLabel: auction.organization?.label ?? null,
    floorRate: bidRateWire(auction.floorRate),
    closesAt: instantText(auction.closesAt),
    ...(include.auctionContext ? { title: auction.title } : {}),
  };
}

export function businessValueWire(value: BusinessValueRecord): BusinessValueWire {
  return value.kind === "value"
    ? { state: "value", method: value.method, position: learnedPositionWire(value.position) }
    : { state: value.kind };
}

/**
 * 옛 확장이 아는 학습 칸으로 옮긴다. 업체 칸(학습 값이든 그 업체 혼자의 맞춤이든)은 그 칸 그대로다. 전국 규칙 값은 옛 칸에 그 방법을
 * 말할 자리가 없어 값 없음(null)으로 낸다 — 방법을 거짓으로 적느니 새 확장에서 보이게 한다.
 */
function legacyCellOf(value: Extract<BusinessValueRecord, { kind: "value" }>): BidBoardLearnedFirmCellWire | null {
  switch (value.source.kind) {
    case "learned-firm": return learnedFirmCellWire(value.source.firm);
    case "rule": return null;
  }
}

export function toBusinessBidValueResponse(record: BusinessBidValueRecord, include: BusinessBidValueInclude): BusinessBidValueV1Response {
  if (record.state === "auction-not-found") return { state: "auction-not-found" };
  const auction = auctionWire(record.auction, include);
  const { value } = record;
  if (include.businessValue) return { state: "valued", auction, value: businessValueWire(value) };
  // 옛 확장에는 이용권 없음을 말할 상태가 없다. 지금까지처럼 값을 받지 않는 사업장으로 닫는다.
  if (value.kind === "no-pass") return { state: "business-not-enabled", auction };
  return { state: "evaluated", auction, value: value.kind === "value" ? legacyCellOf(value) : null };
}
