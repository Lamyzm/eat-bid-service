import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { kstCalendarLookup, kstDateOf } from "./kst-day";
import { kstMonthOf } from "./kst-month";

describe("KST 달력일 찾기", () => {
  test("달과 날은 하나씩 바꿀 때와 같고 KST 자정과 해가 바뀌는 때에 갈린다", () => {
    const calendarOf = kstCalendarLookup();
    for (const at of ["2017-12-01T01:00:00Z", "2026-11-30T14:59:59.999Z", "2026-11-30T15:00:00Z", "2026-12-31T15:00:00Z", "2028-02-29T03:00:00Z"]) {
      const instant = Temporal.Instant.from(at);
      expect(calendarOf(instant)).toEqual({ day: kstDateOf(instant), month: kstMonthOf(instant) });
    }
    expect(calendarOf(Temporal.Instant.from("2026-11-30T15:00:00Z"))).toMatchObject({ day: "2026-12-01", month: "2026-12" });
  });

  test("같은 시각은 다시 바꾸지 않고 앞서 바꾼 것을 낸다", () => {
    const calendarOf = kstCalendarLookup();
    const first = calendarOf(Temporal.Instant.from("2026-12-20T02:00:00Z"));
    expect(calendarOf(Temporal.Instant.from("2026-12-20T02:00:00Z"))).toBe(first);
    expect(calendarOf(Temporal.Instant.from("2026-12-20T02:30:00Z"))).not.toBe(first);
  });
});
