import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { enteredAtOf, ticketOrder, type TicketContender } from "./ticket-order";

const at = (text: string) => Temporal.Instant.from(text);
const POSTED = at("2026-12-05T01:00:00Z");
const EARLY = at("2026-10-01T00:00:00Z");

const contender = (businessNumber: string, overrides: Partial<TicketContender> = {}): TicketContender =>
  ({ businessNumber, enteredAt: EARLY, hasList: true, bidCount: 0, ...overrides });
const numbersOf = (contenders: readonly TicketContender[], auctionAttemptId = 1n, postedAt: Temporal.Instant | null = POSTED) =>
  ticketOrder({ auctionAttemptId, postedAt }, contenders).map((entry) => entry.businessNumber);

/** 공고 300건에서 앞자리에 선 횟수다. */
function firstCounts(contenders: readonly TicketContender[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (let id = 1n; id <= 300n; id += 1n) {
    const [first] = numbersOf(contenders, id);
    counts.set(first!, (counts.get(first!) ?? 0) + 1);
  }
  return counts;
}

describe("번호를 받는 차례", () => {
  test("넘기는 순서가 달라도 같은 공고의 차례는 같다", () => {
    const shops = ["9100000001", "9100000002", "9100000003", "9100000004"].map((number, index) => contender(number, { bidCount: 10 - index }));
    for (let id = 1n; id <= 20n; id += 1n) expect(numbersOf([...shops].reverse(), id)).toEqual(numbersOf(shops, id));
  });

  test("공고가 올라온 뒤에 들어온 사업장은 많이 넣었어도 들어온 순서대로 뒤에 선다", () => {
    const later = contender("9100000001", { enteredAt: at("2026-12-07T00:00:00Z"), bidCount: 900 });
    const late = contender("9100000002", { enteredAt: at("2026-12-06T00:00:00Z"), bidCount: 10 });
    const early = contender("9100000003", { hasList: false });
    expect(numbersOf([later, late, early])).toEqual(["9100000003", "9100000002", "9100000001"]);
    // 올라온 시각에 들어온 사업장까지가 앞이다.
    expect(numbersOf([contender("9100000009", { enteredAt: POSTED, bidCount: 1 }), late])).toEqual(["9100000009", "9100000002"]);
  });

  test("K2가 있는 사업장이 없는 사업장보다 먼저다", () => {
    expect(numbersOf([contender("9100000001", { hasList: false, bidCount: 60 }), contender("9100000002", { bidCount: 1 })])).toEqual(["9100000002", "9100000001"]);
  });

  test("많이 넣은 사업장이 먼저이고, 가장 많이 넣은 곳의 절반 이상끼리는 공고마다 돌아가며 1번을 받는다", () => {
    const [most, half, few] = [contender("9100000001", { bidCount: 100 }), contender("9100000002", { bidCount: 50 }), contender("9100000003", { bidCount: 49 })];
    const counts = firstCounts([most, half, few]);
    expect(counts.get(few.businessNumber)).toBeUndefined();
    expect(counts.get(most.businessNumber)!).toBeGreaterThan(100);
    expect(counts.get(half.businessNumber)!).toBeGreaterThan(100);
    // 남은 사업장에서 같은 일을 되풀이한다. 절반에 못 미친 둘은 앞의 둘 뒤에서 서로 돌아간다.
    const lesser = contender("9100000004", { bidCount: 30 });
    const thirds = new Set(Array.from({ length: 40 }, (_, index) => numbersOf([most, half, few, lesser], BigInt(index + 1))[2]));
    expect(thirds).toEqual(new Set([few.businessNumber, lesser.businessNumber]));
  });

  test("공고가 올라온 시각을 모르면 모두 앞에 들어온 것으로 본다", () => {
    const late = contender("9100000001", { enteredAt: at("2026-12-20T00:00:00Z"), bidCount: 100 });
    expect(numbersOf([contender("9100000002", { bidCount: 1 }), late], 1n, null)).toEqual(["9100000001", "9100000002"]);
  });
});

describe("들어온 시각", () => {
  const pass = (startsAt: string, endsAt: string) => ({ startsAt: at(startsAt), endsAt: at(endsAt) });

  test("등록과 이용권이 함께 있게 된 시각이고 연장한 이용권은 처음 시작한 시각을 지킨다", () => {
    const passes = [pass("2026-10-01T00:00:00Z", "2026-12-10T00:00:00Z"), pass("2026-12-10T00:00:00Z", "2027-01-10T00:00:00Z")];
    expect(enteredAtOf({ registeredAt: at("2026-09-01T00:00:00Z"), passes, postedAt: POSTED })!.toString()).toBe("2026-10-01T00:00:00Z");
    expect(enteredAtOf({ registeredAt: at("2026-11-01T00:00:00Z"), passes, postedAt: POSTED })!.toString()).toBe("2026-11-01T00:00:00Z");
  });

  test("공고가 올라오기 전에 끝난 이용권은 보지 않는다", () => {
    const passes = [pass("2026-08-01T00:00:00Z", "2026-09-01T00:00:00Z"), pass("2026-12-06T00:00:00Z", "2027-01-06T00:00:00Z")];
    expect(enteredAtOf({ registeredAt: at("2026-07-01T00:00:00Z"), passes, postedAt: POSTED })!.toString()).toBe("2026-12-06T00:00:00Z");
    expect(enteredAtOf({ registeredAt: at("2026-07-01T00:00:00Z"), passes: passes.slice(0, 1), postedAt: POSTED })).toBeNull();
  });
});
