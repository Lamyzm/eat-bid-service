import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { kstMonth } from "../../../domain/kst-month";
import { countingMonthsOf, noticeFitOf, type FirmBidMonth, type TicketNotice } from "./ticket-notice-fit";

const [GAON, NURI] = [11n, 12n];
const [MEAT, FISH] = [71n, 72n];
/** 2026-12-01 00:30 KST에 올라온 가온시 육류 공고다. */
const notice: TicketNotice = { postedAt: Temporal.Instant.from("2026-11-30T15:30:00Z"), areaIds: [GAON], itemIds: [MEAT] };
const bids = (month: string, count: number, overrides: Partial<FirmBidMonth> = {}): FirmBidMonth =>
  ({ supplierPartyId: 1n, openedMonth: kstMonth(month), areaIds: [GAON], itemIds: [MEAT], auctionCount: count, ...overrides });

describe("공고에 넣은 횟수와 지역", () => {
  test("공고가 올라온 KST 달의 앞 열두 달만 센다", () => {
    expect(countingMonthsOf(notice.postedAt)).toEqual({ from: kstMonth("2025-12"), before: kstMonth("2026-12") });
    const past = [bids("2025-11", 100), bids("2025-12", 1), bids("2026-11", 2), bids("2026-12", 100)];
    expect(noticeFitOf(notice, past, []).bidCount).toBe(3);
    // 올라온 시각을 모르면 셀 달이 없다. 지역 밖이라고 단정하지 않는다.
    expect(countingMonthsOf(null)).toBeNull();
    expect(noticeFitOf({ ...notice, postedAt: null }, past, [])).toMatchObject({ bidCount: 0, inOrder: true });
  });

  test("지역과 품목이 하나라도 겹치는 공고를 세고, 품목은 양쪽을 모두 알 때만 견준다", () => {
    const past = [
      bids("2026-10", 1, { areaIds: [GAON, NURI], itemIds: [FISH, MEAT] }), bids("2026-10", 10, { itemIds: [FISH] }),
      bids("2026-10", 100, { itemIds: [] }), bids("2026-10", 1000, { areaIds: [NURI] }),
    ];
    expect(noticeFitOf(notice, past, []).bidCount).toBe(101);
    expect(noticeFitOf({ ...notice, itemIds: [] }, past, []).bidCount).toBe(111);
    // 지역을 모르는 공고는 견줄 수 없어 아무도 세지 않는다.
    expect(noticeFitOf({ ...notice, areaIds: [] }, past, [])).toMatchObject({ bidCount: 0, inOrder: true });
  });

  test("다른 지역에만 넣은 사업장은 차례에 들지 않고, 투찰이 없으면 운영자가 정한 지역을 본다", () => {
    const elsewhere = [bids("2026-10", 5, { areaIds: [NURI] })];
    expect(noticeFitOf(notice, elsewhere, []).inOrder).toBe(false);
    // 투찰 기록이 있으면 운영자가 정한 지역보다 앞선다.
    expect(noticeFitOf(notice, elsewhere, [GAON]).inOrder).toBe(false);
    expect(noticeFitOf(notice, [], [NURI]).inOrder).toBe(false);
    expect(noticeFitOf(notice, [], [GAON]).inOrder).toBe(true);
    // 지역을 알 길이 없는 사업장을 지역 밖이라고 하지 않는다.
    expect(noticeFitOf(notice, [], []).inOrder).toBe(true);
  });

  test("공고가 올라온 뒤에 이 지역에 넣기 시작한 사업장은 차례에 들지 않지만 지금은 지역 안이다", () => {
    expect(noticeFitOf(notice, [bids("2026-10", 5, { areaIds: [NURI] }), bids("2026-12", 1)], [])).toEqual({ bidCount: 0, inOrder: false, inAreaNow: true });
  });
});
