/**
 * @module 책임: 홈 `마감 임박 넣을 공고` — 넣을 공고와 같은 대상(고른 사업장의 참가제한지역에서 마감 전인 하한율 90·88 공고) 중 7일 안에 마감하는
 * 공고를 값 없이 읽는 규칙 — 을 소유한다(PDR-0035 결정 3, ADR 0129 결정 1).
 *
 * 대상은 넣을 공고 use case(`GetMyBidBoard`, 사업장 지역 기준)와 같은 함수(`resolveBidBoardScope`·`listOpenBoard`)로 고른다 — 두 화면이 같은
 * 계정에 다른 공고 집합을 말하지 않게 한다. 금액은 싣지 않으므로 그 use case를 부르지 않고 화면 장부(ADR 0068)·공고 배정(ADR 0071)도 쓰지 않는다.
 */
import { Temporal } from "@eatbid/domain";

import { kstDate, kstDateOf, type KstDate } from "../domain/kst-day";
import { NO_BID_BOARD_CONDITIONS, resolveBidBoardScope } from "./bid-board-scope";
import type { BusinessAreaRecord } from "./business-area-reader";
import { boardWindow, listOpenBoard } from "./open-board-listing";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";

/** 마감 임박의 창(KST 날짜 수)이다. 넣을 공고의 마감 칩 `7d`와 같다 — 홈 판의 `이번 주 N건`이다. */
const CLOSING_SOON_DUE = "7d";
const CLOSING_SOON_DAYS = 7;
/** 싣는 공고 수다. 공개 계약 `maxMyHomeClosingRows`와 같다. */
export const MY_HOME_CLOSING_ROWS = 6;

export interface MyHomeClosingAuctionRecord {
  readonly auction: OpenAuctionRecord;
  readonly closesAt: Temporal.Instant;
  readonly closesOn: KstDate;
  readonly daysLeft: number;
  /** 이 공고의 참가제한지역을 받은 고른 사업장이다. 공고의 참가제한지역을 관측하지 못했으면 비어 있다. */
  readonly businessIds: readonly bigint[];
}

export type MyHomeClosingSoonRecord =
  | {
    readonly kind: "rows";
    readonly closesBeforeDate: KstDate;
    readonly total: number;
    readonly truncated: boolean;
    readonly rows: readonly MyHomeClosingAuctionRecord[];
    readonly openAuctionBuildId: bigint | null;
  }
  | { readonly kind: "empty"; readonly closesBeforeDate: KstDate; readonly openAuctionBuildId: bigint | null }
  | { readonly kind: "no-areas" };

/**
 * 고른 사업장(null이면 전부)의 지역으로 목록을 고른다. 지역이 하나도 없으면 목록을 읽지 않는다 — 빈 지역 목록은 목록 reader에서 "지역 미관측
 * 공고만"이 되어 사업장과 무관한 공고가 남는다(넣을 공고와 같은 이유). 소유 판정은 기간 집계가 먼저 했으므로 여기서 남의 사업장은 오지 않는다.
 */
export async function readClosingSoon(input: {
  readonly reader: OpenAuctionReader;
  readonly businessAreas: readonly BusinessAreaRecord[];
  readonly businessIds: readonly bigint[] | null;
  readonly asOf: Temporal.Instant;
}): Promise<{ readonly closing: MyHomeClosingSoonRecord; readonly eligibilityAreaIds: readonly bigint[] }> {
  const scope = resolveBidBoardScope(input.businessAreas, { ...NO_BID_BOARD_CONDITIONS, businessIds: input.businessIds });
  if (scope.codeValueIds.length === 0) return { closing: { kind: "no-areas" }, eligibilityAreaIds: [] };
  const closesBeforeDate = kstDate(boardWindow(input.asOf, CLOSING_SOON_DAYS).closesBeforeDate);
  // 넣을 공고 쪽 나눔과 같은 읽기다(마감 이른 순 한 쪽). 품목 조건이 없으면 품목을 거르지 않는다.
  const listing = await listOpenBoard(input.reader, input.asOf, scope.codeValueIds, {
    itemAtoms: null,
    includeUnknownItem: false,
    due: CLOSING_SOON_DUE,
    page: { cursor: null },
  });
  const today = kstDateOf(input.asOf);
  const rows = listing.auctions.flatMap((auction) => {
    // 목록 규칙이 마감 시각 없는 공고를 이미 뺐다. 타입을 좁히려고 한 번 더 본다.
    if (auction.closesAt === null) return [];
    const closesOn = kstDateOf(auction.closesAt);
    const areaIds = new Set((auction.eligibilityAreas ?? []).map((area) => area.codeValueId));
    return [{
      auction,
      closesAt: auction.closesAt,
      closesOn,
      daysLeft: Temporal.PlainDate.from(today).until(Temporal.PlainDate.from(closesOn)).days,
      businessIds: scope.businesses
        .filter((business) => business.areas.some((area) => areaIds.has(area.codeValueId)))
        .map((business) => business.registeredBusinessId),
    }];
  });
  const closing: MyHomeClosingSoonRecord = rows.length === 0
    ? { kind: "empty", closesBeforeDate, openAuctionBuildId: listing.openAuctionBuildId }
    : {
      kind: "rows",
      closesBeforeDate,
      total: rows.length,
      truncated: listing.nextCursor !== null,
      rows: rows.slice(0, MY_HOME_CLOSING_ROWS),
      openAuctionBuildId: listing.openAuctionBuildId,
    };
  return { closing, eligibilityAreaIds: scope.codeValueIds };
}
