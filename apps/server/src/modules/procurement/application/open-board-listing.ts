/**
 * @module 책임: 넣을 공고 화면이 고른 참가제한지역에서 앞으로 30일(또는 마감 칩) 안에 마감하는 하한율 90·88 공고를 열린 공고 목록 쪽
 * 상한까지 따라 읽거나 마감 순 keyset 한 쪽(100줄)으로 읽고, 잘렸는지·읽은 build와 함께 내는 목록 읽기를 소유한다.
 *
 * 금액 계산·배정과 나눈 이유는 바뀌는 까닭이 달라서다. 이쪽은 마감 창·쪽 상한·하한율 같은 목록 규칙이 바뀔 때 바뀌고, 지역을
 * 무엇으로 정하는지(관심 지역·사업장·둘러보기)와 무관하다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { KST_TIME_ZONE } from "../domain/kst-month";
import type { BidBoardDue } from "./bid-board-scope";
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";

/** 열린 공고 목록 한 쪽의 상한과 같다. */
const BOARD_PAGE_SIZE = 200;
/** 쪽 나눔(`page=deadline-groups`)의 한 쪽 줄 수다. 사업장 값 칸을 줄마다 고르므로 쪽 하나의 계산이 화면 한 번에 끝나는 크기로 둔다. */
export const BOARD_KEYSET_PAGE_SIZE = 100;
/**
 * 따라 읽을 쪽 수의 상한이다. 성수기 이틀·넓은 관심 지역이 겹쳐도 넉넉하게 잡고(1,000건), 그래도 남으면 잘렸다고 응답에 싣는다 —
 * 늦게 마감하는 공고가 말없이 빠지면 안 된다.
 */
const BOARD_MAX_PAGES = 5;
/**
 * 마감 창의 길이(KST 날짜 수)다. 사장님은 오늘·내일만이 아니라 열린 공고를 다 보고 미리 준비한다(2026-10-14 사용자). eaT 공고는
 * 게시부터 마감까지 길어야 두세 주라 30일이면 열린 공고 전부이고, 목록 reader의 시간 창 상한(720시간)에도 든다.
 */
const BOARD_WINDOW_DAYS = 30;
/** 마감 칩마다 창의 KST 날짜 수다. `today`는 오늘 하루, `30d`는 목록 창 전체다. */
const DUE_WINDOW_DAYS: Readonly<Record<BidBoardDue, number>> = { today: 1, "3d": 3, "7d": 7, "30d": BOARD_WINDOW_DAYS };
/** 이 조각이 다루는 하한율이다. 88은 금액을 화면에 보이지 않지만 공고는 목록에 남긴다(PDR-0008). */
export const BOARD_FLOOR_RATES: readonly string[] = ["90.000", "88.000"];

export interface BoardListing {
  readonly auctions: readonly OpenAuctionRecord[];
  readonly closesBeforeDate: string;
  readonly truncated: boolean;
  /** 줄을 읽은 활성 열린 공고 build다. 아직 없거나 읽지 않았으면 null이다. */
  readonly openAuctionBuildId: bigint | null;
  /** 쪽 나눔에서 다음 쪽의 cursor다. 마지막 쪽이거나 쪽 나눔이 아니면 null이다. */
  readonly nextCursor: bigint | null;
}

/** 목록 reader에 그대로 넘기는 조건이다. 지역은 따로 받는다. */
export interface BoardItemFilter {
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
  readonly searchText?: string | null;
  /** 마감 칩이다. 없거나 null이면 30일 창 전체다. */
  readonly due?: BidBoardDue | null;
  /** 바뀐 줄 다시 읽기의 공고 id다. 없거나 null이면 거르지 않는다. */
  readonly auctionAttemptIds?: readonly bigint[] | null;
  /** 쪽 나눔이다. 없거나 null이면 쪽 상한까지 따라 읽는다. */
  readonly page?: { readonly cursor: bigint | null } | null;
  /** 참이면 줄마다 eaT 공고 id를 붙인다(#1446). */
  readonly includeExternalBidId?: boolean;
}

/**
 * 쪽 cursor가 활성 build에서 사라졌다 — build가 바뀌며 그 공고가 마감·취소됐다. 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못하므로
 * controller가 400으로 바꾼다(열린 공고 목록과 같은 규칙).
 */
export class BidBoardCursorNotFound extends Error {
  constructor(readonly cursor: bigint) {
    super("넣을 공고 쪽 cursor가 활성 build에 없다");
    this.name = "BidBoardCursorNotFound";
  }
}

export async function listOpenBoard(
  reader: OpenAuctionReader,
  asOf: Temporal.Instant,
  eligibilityAreaCodeValueIds: readonly bigint[],
  input: BoardItemFilter,
): Promise<BoardListing> {
  const { closesBeforeDate } = boardWindow(asOf, BOARD_WINDOW_DAYS);
  const { closesBefore } = boardWindow(asOf, DUE_WINDOW_DAYS[input.due ?? "30d"]);
  const query = boardQuery(asOf, closesBefore, eligibilityAreaCodeValueIds, input);
  if (input.page !== undefined && input.page !== null) {
    return await listBoardPage(reader, query, closesBefore, closesBeforeDate, input.page.cursor);
  }
  const listed: OpenAuctionRecord[] = [];
  let cursor: bigint | null = null;
  let truncated = false;
  let openAuctionBuildId: bigint | null = null;
  for (let page = 1; ; page += 1) {
    const listing = await reader.listOpen({ ...query, cursor });
    if (listing.kind !== "page") {
      // 첫 쪽은 cursor 없이 읽으므로 사라진 cursor가 일어날 수 없다. 일어나면 계약 위반이라 장애로 닫는다.
      if (cursor === null) throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
      // 다음 쪽을 읽는 사이 목록이 바뀌었다. 읽은 데까지 내고 잘렸다고 말한다.
      truncated = true;
      break;
    }
    openAuctionBuildId ??= listing.page.snapshotLineage?.buildId ?? null;
    listed.push(...listing.page.auctions);
    cursor = listing.page.nextCursor;
    if (cursor === null) break;
    if (page >= BOARD_MAX_PAGES) {
      truncated = true;
      break;
    }
  }
  return { auctions: listed.filter((auction) => onBoard(auction, closesBefore)), closesBeforeDate, truncated, openAuctionBuildId, nextCursor: null };
}

/**
 * 쪽 하나를 읽는다. reader가 마감 순 keyset이고 하한율도 SQL에서 거르므로 마감 창 밖 줄은 쪽 끝에만 모인다 — 그 줄을 잘라 냈으면 뒤 쪽도
 * 모두 창 밖이라 다음 cursor가 없다.
 */
async function listBoardPage(
  reader: OpenAuctionReader,
  query: Omit<OpenAuctionQuery, "cursor">,
  closesBefore: Temporal.Instant,
  closesBeforeDate: string,
  cursor: bigint | null,
): Promise<BoardListing> {
  const listing = await reader.listOpen({ ...query, cursor, limit: BOARD_KEYSET_PAGE_SIZE });
  if (listing.kind !== "page") throw new BidBoardCursorNotFound(listing.cursor);
  const auctions = listing.page.auctions.filter((auction) => onBoard(auction, closesBefore));
  const clipped = auctions.length < listing.page.auctions.length;
  return {
    auctions,
    closesBeforeDate,
    truncated: false,
    openAuctionBuildId: listing.page.snapshotLineage?.buildId ?? null,
    nextCursor: clipped ? null : listing.page.nextCursor,
  };
}

export function boardQuery(
  asOf: Temporal.Instant,
  closesBefore: Temporal.Instant,
  eligibilityAreaCodeValueIds: readonly bigint[],
  input: BoardItemFilter,
): Omit<OpenAuctionQuery, "cursor"> {
  // 목록 reader는 시간 창만 받는다. 올림한 만큼 넘친 행은 `onBoard`가 날짜 경계로 다시 자른다.
  const hours = Math.min(720, Math.max(1, Math.ceil(asOf.until(closesBefore).total({ unit: "hours" }))));
  return {
    asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds,
    itemAtoms: input.itemAtoms,
    includeUnknownItem: input.includeUnknownItem,
    searchText: input.searchText ?? null,
    onlyWithoutBids: false,
    closesWithinHours: hours,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    limit: BOARD_PAGE_SIZE,
    floorRates: BOARD_FLOOR_RATES,
    auctionAttemptIds: input.auctionAttemptIds ?? null,
    ...(input.includeExternalBidId === true ? { includeExternalBidId: true } : {}),
  };
}

function onBoard(auction: OpenAuctionRecord, closesBefore: Temporal.Instant): boolean {
  return auction.closesAt !== null
    && Temporal.Instant.compare(auction.closesAt, closesBefore) < 0
    // 하한율 미관측 공고는 남긴다. 하한율은 상세 수집에서만 오므로 그 수집이 밀린 날 행을 빼면 공고가 흔적 없이 사라진다.
    && (auction.floorRate === null || BOARD_FLOOR_RATES.includes(auction.floorRate));
}

/** 오늘부터 `days`일의 KST 달력 창이다. UTC로 자르면 밤 9시 이후 요청이 하루 밀린다. */
export function boardWindow(
  asOf: Temporal.Instant,
  days: number,
): { readonly closesBeforeDate: string; readonly closesBefore: Temporal.Instant } {
  const closesBeforeDate = asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().add({ days });
  return {
    closesBeforeDate: closesBeforeDate.toString(),
    closesBefore: closesBeforeDate.toZonedDateTime(KST_TIME_ZONE).toInstant(),
  };
}

/** 마감 칩 하나의 창 끝이다. 조건 건수가 칩마다 센다. */
export function dueClosesBefore(asOf: Temporal.Instant, due: BidBoardDue): Temporal.Instant {
  return boardWindow(asOf, DUE_WINDOW_DAYS[due]).closesBefore;
}

export function emptyListing(asOf: Temporal.Instant): BoardListing {
  return {
    auctions: [],
    closesBeforeDate: boardWindow(asOf, BOARD_WINDOW_DAYS).closesBeforeDate,
    truncated: false,
    openAuctionBuildId: null,
    nextCursor: null,
  };
}
