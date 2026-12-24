import { describe, expect, test } from "bun:test";
import { openingDayListSpanDays } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../../account/application/account-repository";
import { kstDate } from "../../domain/kst-day";
import { ListMyOpeningDays } from "./list-my-opening-days";
import { ListOpeningDays, openingDaysOf } from "./list-opening-days";
import type { OpeningDayListReader } from "./opening-day-list-reader";
import { openingDayListWindow } from "./opening-day-window";

const NOW = Temporal.Instant.from("2026-02-24T02:10:00Z");
const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });

/** 답하는 수는 고정하고 무엇을 물었는지만 모은다. */
function reader() {
  const asked = { all: [] as unknown[], own: [] as Parameters<OpeningDayListReader["listOwn"]>[1][] };
  const port: OpeningDayListReader = {
    list: async (_snapshot, input) => {
      asked.all.push(input);
      return {
        lineage: null,
        counts: [
          { day: kstDate("2026-02-24"), sidoCodeValueId: null, count: 1, awardedCount: 0 },
          { day: kstDate("2026-02-24"), sidoCodeValueId: 31n, count: 5, awardedCount: 3 },
        ],
        regions: [],
      };
    },
    listOwn: async (_snapshot, input) => {
      asked.own.push(input);
      return { counts: [{ day: kstDate("2026-02-23"), sidoCodeValueId: 31n, count: 2 }], regions: [] };
    },
  };
  return { asked, port };
}

describe("개찰일 목록의 기간", () => {
  test("KST 오늘이 마지막 날이고 하루 수가 계약의 기간과 같다", () => {
    const window = openingDayListWindow(NOW);
    expect<string>(window.to).toBe("2026-02-24");
    expect<string>(window.from).toBe("2025-02-24");
    const spanHours = window.openedBefore.since(window.openedFrom, { largestUnit: "hours" }).hours;
    expect(spanHours / 24).toBe(openingDayListSpanDays);
  });

  test("KST 자정 앞뒤로 마지막 날이 바뀐다", () => {
    expect<string>(openingDayListWindow(Temporal.Instant.from("2026-02-24T14:59:59Z")).to).toBe("2026-02-24");
    expect<string>(openingDayListWindow(Temporal.Instant.from("2026-02-24T15:00:00Z")).to).toBe("2026-02-25");
  });
});

describe("날짜별로 묶기", () => {
  test("이른 날부터 놓고 하루의 합은 시도와 모르는 지역을 더한 수다", () => {
    const count = (day: string, sidoCodeValueId: bigint | null, value: number) => ({ day: kstDate(day), sidoCodeValueId, count: value });
    const days = openingDaysOf([count("2026-02-24", null, 1), count("2026-02-24", 32n, 7), count("2026-02-23", 31n, 2), count("2026-02-24", 31n, 7)]);
    expect<readonly string[]>(days.map((day) => day.day)).toEqual(["2026-02-23", "2026-02-24"]);
    expect(days[1]!.total).toBe(15);
    expect(days[1]!.sidos.map((sido) => sido.sidoCodeValueId)).toEqual([31n, 32n, null]);
  });
});

describe("개찰일 목록 조회", () => {
  test("명단을 열어도 되는 시각을 지금보다 20분 앞으로 넘긴다", async () => {
    const { asked, port } = reader();
    const record = await Effect.runPromise(new ListOpeningDays(snapshot, port, fixedClock(NOW)).execute());
    expect(asked.all).toHaveLength(1);
    expect(String((asked.all[0] as { publishedThrough: Temporal.Instant }).publishedThrough)).toBe("2026-02-24T01:50:00Z");
    expect(record.days).toHaveLength(1);
    expect(record.days[0]!.total).toBe(6);
  });

  test("내 목록은 이 계정에 이어진 업체만 묻고, 남의 사업장 id면 읽기 전에 거절한다", async () => {
    const { asked, port } = reader();
    const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
      registeredBusinessId,
      businessNumber: "9000000016",
      registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
      supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
      location: null,
    });
    const useCase = new ListMyOpeningDays(
      snapshot,
      { find: async () => ({ kind: "not-found" }), list: async () => [business(3n, 7701n), business(4n, null), business(5n, 7702n)] },
      { roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }) },
      port,
      fixedClock(NOW),
    );
    const execute = (businessIds: readonly bigint[] | null) => useCase.execute({ workspaceId: 4n, businessIds });
    const run = (businessIds: readonly bigint[] | null) => Effect.runPromise(execute(businessIds));
    expect((await run(null)).days.map((day) => day.total)).toEqual([2]);
    await run([5n]);
    expect(asked.own.map((input) => input.supplierPartyIds)).toEqual([[7701n, 7702n], [7702n]]);
    expect(String(asked.own[0]!.publishedThrough)).toBe("2026-02-24T01:50:00Z");
    // 업체로 이어지지 않은 내 사업장은 거절이 아니라 빈 목록이다.
    expect((await run([4n])).days).toEqual([]);
    expect(await Effect.runPromise(Effect.flip(execute([5n, 99n])))).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(asked.own).toHaveLength(2);
  });
});
