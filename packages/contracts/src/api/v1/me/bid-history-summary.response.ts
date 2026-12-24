/**
 * @module 책임: 지난 1년 넣은 공고 요약(`summarizeMyBidHistory`)의 공개 응답 — 사업장마다의 수와 합친 수(참가제한지역·품목·모르는 공고), 센 창,
 * 근거 — 을 소유한다(#1325).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 수를 냈는지, 못 냈으면 까닭이 무엇인지다. 수 0 하나로 합치면 화면이 "넣은 적 없음"과 "알 수 없음"을 같게 그린다(AGENTS 3).
 *
 * - `counted`: 창 안에 넣은 공고가 있다.
 * - `no-bids`: 원본 업체는 이어졌는데 창 안에 넣은 공고가 없다.
 * - `not-linked`: 원본 업체로 이어지지 않아 넣은 기록을 알 수 없다. 합친 수에서는 이어진 사업장이 하나도 없다는 뜻이고 등록 사업장이 없는
 *   계정도 여기 든다.
 * - `not-computed`: 근거 mart 셋 가운데 활성 build가 없는 것이 있어 셀 수 없다.
 */
export const BID_HISTORY_STATES = ["counted", "no-bids", "not-linked", "not-computed"] as const;
export const bidHistoryStateSchema = z.enum(BID_HISTORY_STATES).meta({ id: "BidHistoryState" });

/**
 * 한 범위(사업장 하나 또는 고른 사업장 전부)가 창 안에 넣은 공고의 수다. 모든 수는 **서로 다른 공고 수**이고, `counted`가 아니면 수는 0이고 목록은
 * 비어 있다.
 */
export const bidHistoryTallySchema = z.strictObject({
  state: bidHistoryStateSchema,
  noticeCount: nonNegativeCountSchema,
  /**
   * 참가제한지역마다의 공고 수다. 많은 순이고 같으면 코드 순이며 자르지 않는다. 공고 하나가 지역 여럿에 열렸으면 지역마다 1이라 더하면
   * `noticeCount`보다 클 수 있다. 공고지역이 아니다(AGENTS 6).
   */
  areas: z.array(z.strictObject({ area: eligibilityAreaSchema, count: nonNegativeCountSchema })).max(maxEligibilityAreaSelection),
  /** 참가제한지역을 읽지 못했거나 참가제한지역 회차 mart에 아직 없는 공고다. "제한 없음"이 아니다. */
  unknownAreaCount: nonNegativeCountSchema,
  /**
   * 품목 원자마다의 공고 수다. 넣은 적 있는 원자만 화면이 그리는 고정 순서(`AUCTION_ITEM_ATOMS`)로 싣는다. 공고 하나가 원자 여럿이면 원자마다 1이다.
   * `item`은 열린 공고 목록의 `items` 조건에 그대로 보낼 수 있는 글자다.
   */
  items: z.array(z.strictObject({
    itemCodeValueId: positiveBigintTextSchema,
    item: auctionItemAtomSchema,
    count: nonNegativeCountSchema,
  })).max(AUCTION_ITEM_ATOMS.length),
  /** 원천의 품목 칸이 비어 있던 공고다. 제목에서 품목을 읽어 채우지 않는다. */
  emptyItemCount: nonNegativeCountSchema,
  /**
   * 품목 글자는 있는데 여덟 원자로 하나도 읽지 못했거나, 회차 요약에 줄이 없는 공고다. 줄은 다음 build에 생길 수도 있고, 공고일이나 기초금액을
   * 관측하지 못해 계속 없을 수도 있다.
   */
  unknownItemCount: nonNegativeCountSchema,
}).meta({ id: "BidHistoryTally" });

/**
 * 고른 사업장들이 지난 1년에 넣은 공고를 참가제한지역과 품목으로 센 수다. 새 넣을 공고 화면이 처음 목록을 거르는 재료다(#1249).
 *
 * - "넣은 공고"는 그 사업장 업체의 투찰이 개찰 명단에 있는 공고다(결과 장부의 명단 줄과 같은 정의). 개찰 전 공고는 들지 않는다.
 * - `window`는 개찰 시각 기준이다. 시작은 KST 오늘에서 12달 거슬러 간 날의 다음 날 0시이고 끝은 요청 시각이다.
 * - `total`은 합친 수다. 같은 공고에 사업장 둘이 넣어도 1이라 `businesses`를 더하면 `total`보다 클 수 있다. `total.state`가
 *   `counted`여도 `not-linked` 사업장이 섞여 있을 수 있고, 그때는 그 사업장을 뺀 나머지의 수다. 어느 사업장이 빠졌는지는 `businesses`의 `state`로 안다.
 *   `not-computed`는 근거 mart가 모든 사업장에 함께 쓰여 이어진 사업장 전부와 `total`에 같이 나온다.
 * - `businesses`는 고른 사업장마다 한 줄이며 기록이 없는 사업장도 빠지지 않는다. 까닭은 `state`가 말한다.
 * - 내 기록이라 이용권과 상관없이 같다.
 * - 근거(AGENTS 7): 넣은 공고는 업체 회차 mart, 지역은 참가제한지역 회차 mart, 품목은 회차 요약 mart의 활성 build에서 읽는다. 그 build 뒤에
 *   개찰한 공고는 다음 build에 든다.
 */
export const myBidHistorySummaryV1ResponseSchema = z.strictObject({
  window: z.strictObject({ openedFrom: instantTextSchema, openedBefore: instantTextSchema }),
  total: bidHistoryTallySchema,
  businesses: z.array(bidHistoryTallySchema.safeExtend({ businessId: positiveBigintTextSchema })
    .meta({ id: "BusinessBidHistoryTally" })).max(maxRegisteredBusinesses),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    firmRoundBuild: martBuildLineageSchema,
    eligibilityRoundBuild: martBuildLineageSchema,
    roundSummaryBuild: martBuildLineageSchema,
  }),
}).meta({ id: "MyBidHistorySummaryV1Response" });

export type BidHistoryState = z.output<typeof bidHistoryStateSchema>;
export type BidHistoryTally = z.output<typeof bidHistoryTallySchema>;
export type MyBidHistorySummaryV1Response = z.output<typeof myBidHistorySummaryV1ResponseSchema>;
