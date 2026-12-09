/**
 * @module 책임: 넣을 공고 화면이 고른 참가제한지역에서 앞으로 30일 안에 마감하는 하한율 90·88 공고를 열린 공고 목록 쪽 상한까지 따라
 * 읽고, 잘렸는지와 함께 내는 목록 읽기를 소유한다.
 *
 * 금액 계산·배정과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 마감 창·쪽 상한·하한율 같은 목록 규칙이 바뀔 때 바뀌고, 지역을
 * 무엇으로 정하는지(관심 지역·사업장·둘러보기)와 무관하다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { KST_TIME_ZONE } from "../domain/kst-month";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";

/** 열린 공고 목록 한 쪽의 상한과 같다. */
const BOARD_PAGE_SIZE = 200;
/**
 * 따라 읽을 쪽 수의 상한이다. 하한율은 목록을 읽은 뒤에 거르므로 다른 하한율 공고도 쪽을 차지한다. 성수기 이틀·넓은 관심 지역이
 * 겹쳐도 넉넉하게 잡고(1,000건), 그래도 남으면 잘렸다고 응답에 싣는다 — 늦게 마감하는 공고가 말없이 빠지면 안 된다.
 */
const BOARD_MAX_PAGES = 5;
/**
 * 마감 창의 길이(KST 날짜 수)다. 사장님은 오늘·내일만이 아니라 열린 공고를 다 보고 미리 준비한다(2026-10-14 사용자). eaT 공고는
 * 게시부터 마감까지 길어야 두세 주라 30일이면 열린 공고 전부이고, 목록 reader의 시간 창 상한(720시간)에도 든다.
 */
const BOARD_WINDOW_DAYS = 30;
/** 이 조각이 다루는 하한율이다. 88은 금액을 화면에 보이지 않지만 공고는 목록에 남긴다(PDR-0008). */
const BOARD_FLOOR_RATES: readonly string[] = ["90.000", "88.000"];

export interface BoardListing {
  readonly auctions: readonly OpenAuctionRecord[];
  readonly closesBeforeDate: string;
  readonly truncated: boolean;
}

/** 목록 reader에 그대로 넘기는 품목 조건이다. */
export interface BoardItemFilter {
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
}

export async function listOpenBoard(
  reader: OpenAuctionReader,
  asOf: Temporal.Instant,
  eligibilityAreaCodeValueIds: readonly bigint[],
  input: BoardItemFilter,
): Promise<BoardListing> {
  const { closesBeforeDate, closesBefore } = boardWindow(asOf);
  // 목록 reader는 시간 창만 받는다. 올림한 만큼 넘친 행은 아래에서 날짜 경계로 다시 자른다.
  const hours = Math.min(720, Math.max(1, Math.ceil(asOf.until(closesBefore).total({ unit: "hours" }))));

  const query = {
    asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds,
    itemAtoms: input.itemAtoms,
    includeUnknownItem: input.includeUnknownItem,
    searchText: null,
    onlyWithoutBids: false,
    closesWithinHours: hours,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    limit: BOARD_PAGE_SIZE,
  };
  const listed: OpenAuctionRecord[] = [];
  let cursor: bigint | null = null;
  let truncated = false;
  for (let page = 1; ; page += 1) {
    const listing = await reader.listOpen({ ...query, cursor });
    if (listing.kind !== "page") {
      // 첫 쪽은 cursor 없이 읽으므로 사라진 cursor가 일어날 수 없다. 일어나면 계약 위반이라 장애로 닫는다.
      if (cursor === null) throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
      // 다음 쪽을 읽는 사이 목록이 바뀌었다. 읽은 데까지 내고 잘렸다고 말한다.
      truncated = true;
      break;
    }
    listed.push(...listing.page.auctions);
    cursor = listing.page.nextCursor;
    if (cursor === null) break;
    if (page >= BOARD_MAX_PAGES) {
      truncated = true;
      break;
    }
  }

  const auctions = listed.filter((auction) =>
    auction.closesAt !== null
    && Temporal.Instant.compare(auction.closesAt, closesBefore) < 0
    // 하한율 미관측 공고는 남긴다. 하한율은 상세 수집에서만 오므로 그 수집이 밀린 날 행을 빼면 공고가 흔적 없이 사라진다.
    && (auction.floorRate === null || BOARD_FLOOR_RATES.includes(auction.floorRate)));
  return { auctions, closesBeforeDate, truncated };
}

/** 오늘부터 `BOARD_WINDOW_DAYS`일의 KST 달력 창이다. UTC로 자르면 밤 9시 이후 요청이 하루 밀린다. */
function boardWindow(asOf: Temporal.Instant): { readonly closesBeforeDate: string; readonly closesBefore: Temporal.Instant } {
  const closesBeforeDate = asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().add({ days: BOARD_WINDOW_DAYS });
  return {
    closesBeforeDate: closesBeforeDate.toString(),
    closesBefore: closesBeforeDate.toZonedDateTime(KST_TIME_ZONE).toInstant(),
  };
}

export function emptyListing(asOf: Temporal.Instant): BoardListing {
  return { auctions: [], closesBeforeDate: boardWindow(asOf).closesBeforeDate, truncated: false };
}
