import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { kstMonth } from "../../../domain/kst-month";
import { bidCountIn, countingMonthsOf, type FirmBidMonth, type TicketNotice } from "./ticket-notice-fit";

const [GAON, NURI] = [11n, 12n];
const [MEAT, FISH] = [71n, 72n];
/** 2026-12-01 00:30 KST에 올라온 가온시 육류 공고다. */
const notice: TicketNotice = { postedAt: Temporal.Instant.from("2026-11-30T15:30:00Z"), areaIds: [GAON], areaCodes: ["15653"], itemIds: [MEAT] };
const bids = (month: string, count: number, overrides: Partial<FirmBidMonth> = {}): FirmBidMonth =>
  ({ supplierPartyId: 1n, openedMonth: kstMonth(month), areaIds: [GAON], itemIds: [MEAT], auctionCount: count, ...overrides });
const countOf = (past: readonly FirmBidMonth[], overrides: Partial<TicketNotice> = {}) => {
  const asked = { ...notice, ...overrides };
  return bidCountIn(asked, countingMonthsOf(asked.postedAt))(past);
};

describe("공고와 지역·품목이 겹치는 공고에 넣은 횟수", () => {
  test("공고가 올라온 KST 달의 앞 열두 달만 센다", () => {
    expect(countingMonthsOf(notice.postedAt)).toEqual({ from: kstMonth("2025-12"), before: kstMonth("2026-12") });
    const past = [bids("2025-11", 100), bids("2025-12", 1), bids("2026-11", 2), bids("2026-12", 100)];
    expect(countOf(past)).toBe(3);
    // 올라온 시각을 모르면 셀 달이 없다.
    expect(countingMonthsOf(null)).toBeNull();
    expect(countOf(past, { postedAt: null })).toBe(0);
  });

  test("지역과 품목이 하나라도 겹치는 공고를 세고, 품목은 양쪽을 모두 알 때만 견준다", () => {
    const past = [
      bids("2026-10", 1, { areaIds: [GAON, NURI], itemIds: [FISH, MEAT] }), bids("2026-10", 10, { itemIds: [FISH] }),
      bids("2026-10", 100, { itemIds: null }), bids("2026-10", 1000, { areaIds: [NURI] }), bids("2026-10", 5000, { itemIds: [] }), bids("2026-10", 5000, { areaIds: null }),
    ];
    expect(countOf(past)).toBe(101);
    expect(countOf(past, { itemIds: [] })).toBe(5111);
    // 지역을 모르는 공고는 견줄 수 없어 아무도 세지 않는다.
    expect(countOf(past, { areaIds: [] })).toBe(0);
  });
});
