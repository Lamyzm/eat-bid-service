/**
 * @module 책임: 사업장 하나·eaT 공고 하나 값 application record와 넣을 공고의 사업장 값 칸 record를 공개 V1 응답으로 직렬화하는 순수
 * presenter다. 값 칸을 모르는 옛 확장을 위해 같은 판정을 옛 갈래로 옮기는 일도 여기서 한다(#533).
 */
import type {
  BidBoardLearnedFirmCellWire,
  BusinessBidValueAuctionWire,
  BusinessBidValueV1Response,
  BusinessValueMethod,
  BusinessValueWire,
  OpenedBusinessValueWire,
} from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { AccountValueRecord, BusinessValueRecord, OpenedValueRecord } from "../../application/decide-business-value";
import type { BusinessBidValueRecord } from "../../application/get-business-bid-value";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { businessValueModelsWire } from "./value-models.presenter";
import { learnedFirmCellWire, learnedPositionWire } from "./learned-pick.presenter";

/** 응답에 더 실을 것이다. 요청하지 않은 칸은 key째 빼 옛 확장·web이 모르는 key를 받지 않게 한다. */
type BusinessBidValueInclude = {
  readonly businessValue: boolean;
  readonly auctionContext: boolean;
  /** 받아야 정해지는 값을 `not-received`로 낸다(ADR 0147). 물어보지 않은 확장에는 `not-computed`다. */
  readonly notReceived: boolean;
};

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

/**
 * 공개 wire의 방법이다. 선정된 V6 값(`segment-pick`)은 `market-pick`(업체 자기 기록으로 고른 값)으로 나간다 — 값 칸의 method는 배포된 옛
 * 확장 zip이 strict enum으로 읽어 새 값을 넣으면 응답 전체를 거부한다. 정확한 모델은 값 모델 목록 칸이 말한다(ADR 0124).
 */
export function businessValueMethodWire(method: Extract<BusinessValueRecord, { kind: "value" }>["method"]): BusinessValueMethod {
  return method === "segment-pick" ? "market-pick" : method;
}

export function businessValueWire(value: AccountValueRecord): BusinessValueWire {
  return value.kind === "value"
    ? { state: "value", method: businessValueMethodWire(value.method), position: learnedPositionWire(value.position) }
    // 배포된 확장과 옛 web이 strict 응답으로 읽는 칸이라 새 상태를 싣지 않는다.
    : { state: value.kind === "not-opened" || value.kind === "not-received" ? "not-computed" : value.kind };
}

function openedValueWire(value: OpenedValueRecord, include: BusinessBidValueInclude): OpenedBusinessValueWire {
  return value.kind === "not-received" && include.notReceived ? { state: "not-received" } : businessValueWire(value);
}

/**
 * 옛 확장이 아는 학습 칸으로 옮긴다. 업체 칸(학습 값이든 그 업체 혼자의 맞춤이든)은 그 칸 그대로다. 전국 규칙 값은 옛 칸에 그 방법을
 * 말할 자리가 없어 값 없음(null)으로 낸다 — 방법을 거짓으로 적느니 새 확장에서 보이게 한다.
 */
function legacyCellOf(value: Extract<BusinessValueRecord, { kind: "value" }>): BidBoardLearnedFirmCellWire | null {
  switch (value.source.kind) {
    case "learned-firm": return learnedFirmCellWire(value.source.firm);
    // 이번 달 선정으로 낸 값(ADR 0124)도 옛 칸에 그 까닭을 말할 자리가 없어 전국 규칙과 같이 값 없음으로 낸다.
    case "selected-market":
    case "selected-segment":
    // 형제 사업장과 나눠 배정한 값(ADR 0142)도 같다. 옛 확장에 나누기 전 값을 내면 사이트와 다른 값이 된다.
    case "assigned":
    case "rule": return null;
  }
}

export function toBusinessBidValueResponse(record: BusinessBidValueRecord, include: BusinessBidValueInclude): BusinessBidValueV1Response {
  if (record.state === "auction-not-found") return { state: "auction-not-found" };
  const auction = auctionWire(record.auction, include);
  const { value } = record;
  if (include.businessValue) {
    const valued = { state: "valued" as const, auction, value: openedValueWire(value, include) };
    // `include=value-models`일 때만 key를 싣는다(ADR 0124).
    if (record.valueModels === undefined) return valued;
    return { ...valued, valueModels: record.valueModels === null ? null : businessValueModelsWire(record.valueModels) };
  }
  // 옛 확장에는 이용권 없음을 말할 상태가 없다. 지금까지처럼 값을 받지 않는 사업장으로 닫는다.
  if (value.kind === "no-pass") return { state: "business-not-enabled", auction };
  return { state: "evaluated", auction, value: value.kind === "value" ? legacyCellOf(value) : null };
}
