import { describe, expect, test } from "bun:test";
import type { OperatorCallResult } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { callOrder, CALL_RESULT_EFFECTS, firmSeat, groupedBySeat, holderAt, liveCallAt, sharesSeat, type FirmSeat } from "./call-rules";

const instant = (text: string) => Temporal.Instant.from(text);

describe("업체 통화 규칙", () => {
  test("맡은 날에서 사흘 지난 날이 끝날 때까지 맡은 것으로 보고, 나흘째 0시에 풀린다", () => {
    // KST로 1월 1일 23시 30분에 맡았다. UTC 날짜로 세면 하루가 어긋난다.
    const hold = { principalId: 11n, latestAt: instant("2027-01-01T14:30:00Z") };
    expect(holderAt(hold, instant("2027-01-04T14:59:59Z"))).toEqual({ principalId: 11n, throughOn: "2027-01-04" as never });
    expect(holderAt(hold, instant("2027-01-04T15:00:00Z"))).toBeNull();
    expect(holderAt(null, instant("2027-01-01T15:00:00Z"))).toBeNull();
  });

  test("한 시간이 지난 열린 통화는 통화 중으로 보지 않는다", () => {
    const call = { callId: 5n, principalId: 11n, startedAt: instant("2027-01-01T01:00:00Z") };
    expect(liveCallAt(call, instant("2027-01-01T01:59:59Z"))).toBe(call);
    expect(liveCallAt(call, instant("2027-01-01T02:00:00Z"))).toBeNull();
    expect(liveCallAt(null, instant("2027-01-01T01:00:00Z"))).toBeNull();
  });

  test("다시 전화할 결과는 목록에 남고, 번호는 틀린 번호와 거절에서만 지운다", () => {
    const pick = (test: (result: OperatorCallResult) => boolean) =>
      (Object.keys(CALL_RESULT_EFFECTS) as OperatorCallResult[]).filter(test).sort();
    expect(pick((result) => CALL_RESULT_EFFECTS[result].leavesList)).toEqual(["not-interested", "record-sent", "refused"]);
    expect(pick((result) => CALL_RESULT_EFFECTS[result].clearsPhone !== "none")).toEqual(["refused", "wrong-number"]);
    expect(pick((result) => CALL_RESULT_EFFECTS[result].declinesFirm)).toEqual(["refused"]);
  });

  test("지역이나 품목을 모르는 업체는 자리를 말하지 않고, 품목이 하나라도 같으면 같은 자리다", () => {
    const area = { codeValueId: 900n } as never;
    const items = [{ item: "육류", bidCount: 8 }, { item: "가금류", bidCount: 2 }] as never;
    expect(firmSeat(undefined)).toBeNull();
    expect(firmSeat({ mainArea: null, topItems: items, singleItemBidCount: 10, severalItemBidCount: 0 })).toBeNull();
    expect(firmSeat({ mainArea: area, topItems: [] as never, singleItemBidCount: 0, severalItemBidCount: 0 })).toBeNull();
    const meat: FirmSeat = { areaCodeValueId: 900n, items: ["육류", "가금류"] };
    expect(sharesSeat(meat, { areaCodeValueId: 900n, items: ["가금류"] })).toBe(true);
    expect(sharesSeat(meat, { areaCodeValueId: 901n, items: ["육류"] })).toBe(false);
    expect(sharesSeat(meat, { areaCodeValueId: 900n, items: ["농산물"] })).toBe(false);
  });

  test("지역과 첫 품목이 같은 업체를 먼저 나온 업체 뒤에 모으고, 자리를 모르는 업체끼리는 모으지 않는다", () => {
    const seats = new Map<bigint, FirmSeat>([
      [1n, { areaCodeValueId: 900n, items: ["육류"] }],
      [3n, { areaCodeValueId: 901n, items: ["육류"] }],
      [5n, { areaCodeValueId: 900n, items: ["육류", "가금류"] }],
      // 첫 품목이 다르면 다른 묶음이다.
      [6n, { areaCodeValueId: 900n, items: ["가금류", "육류"] }],
    ]);
    expect(groupedBySeat([1n, 2n, 3n, 4n, 5n, 6n], (id) => seats.get(id) ?? null)).toEqual([1n, 5n, 2n, 3n, 4n, 6n]);
    expect(groupedBySeat([], () => null)).toEqual([]);
  });

  test("번호가 없는 업체는 지역과 품목이 같아도 번호가 있는 업체 뒤로 모으고, 그 안에서도 담은 차례와 묶음을 지킨다", () => {
    const meat: FirmSeat = { areaCodeValueId: 900n, items: ["육류"] };
    const seats = new Map([[1n, meat], [3n, meat], [4n, meat], [6n, meat]]);
    const entries = [1n, 2n, 3n, 4n, 5n, 6n].map((supplierPartyId) => ({ supplierPartyId, hasPhone: [2n, 3n, 4n].includes(supplierPartyId) }));
    expect(callOrder(entries, (id) => seats.get(id) ?? null)).toEqual([2n, 3n, 4n, 1n, 6n, 5n]);
  });
});
