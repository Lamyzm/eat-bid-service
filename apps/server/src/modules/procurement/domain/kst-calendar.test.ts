import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { kstDate, kstDateOf } from "./kst-day";
import { KST_TIME_ZONE, kstMonth, kstMonthOf } from "./kst-month";

const at = (text: string) => Temporal.Instant.from(text);
const temporalDate = (instant: Temporal.Instant) => instant.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().toString();

/** 답이 Temporal과 다른 시각이다. 수만 건을 하나씩 단언하면 느려서 다른 것만 모은다. */
function mismatches(instants: Iterable<Temporal.Instant>): string[] {
  const wrong: string[] = [];
  for (const instant of instants) {
    const date = temporalDate(instant);
    if (kstDateOf(instant) !== date || kstMonthOf(instant) !== date.slice(0, 7)) wrong.push(`${instant.toString()} ${date} ${kstDateOf(instant)} ${kstMonthOf(instant)}`);
  }
  return wrong;
}

/** 씨앗이 같으면 같은 수를 내는 난수다. 실패한 시각을 다시 볼 수 있게 한다. */
function* randomInstants(from: string, before: string, count: number): Generator<Temporal.Instant> {
  const start = at(from).epochMilliseconds;
  const width = at(before).epochMilliseconds - start;
  let state = 1_462;
  const next = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
  for (let index = 0; index < count; index += 1) yield Temporal.Instant.fromEpochMilliseconds(start + Math.floor(next() * width));
}

function* aroundMidnights(fromYear: number, throughYear: number): Generator<Temporal.Instant> {
  let day = Temporal.PlainDate.from({ year: fromYear, month: 1, day: 1 });
  while (day.year <= throughYear) {
    const midnight = day.toZonedDateTime(KST_TIME_ZONE).toInstant();
    yield midnight.subtract({ milliseconds: 1 });
    yield midnight;
    yield midnight.add({ milliseconds: 1 });
    day = day.add({ days: 1 });
  }
}

/** 수만 건을 Temporal로도 세는 시험은 몇 초가 걸려 bun의 기본 제한(5초)에 가깝다. */
const COMPARISON_TIMEOUT_MILLISECONDS = 30_000;

describe("시각이 속한 KST 달과 날", () => {
  test("달과 해의 경계는 1밀리초 앞뒤로 갈린다", () => {
    expect(kstDateOf(at("2026-12-31T14:59:59.999Z"))).toBe(kstDate("2026-12-31"));
    expect(kstDateOf(at("2026-12-31T15:00:00Z"))).toBe(kstDate("2027-01-01"));
    expect(kstMonthOf(at("2026-11-30T14:59:59.999Z"))).toBe(kstMonth("2026-11"));
    expect(kstMonthOf(at("2026-11-30T15:00:00Z"))).toBe(kstMonth("2026-12"));
  });

  test("윤년은 2월 29일이 있고, 400으로 나뉘지 않는 100의 배수 해에는 없다", () => {
    expect(kstDateOf(at("2024-02-28T15:00:00Z"))).toBe(kstDate("2024-02-29"));
    expect(kstDateOf(at("2000-02-28T15:00:00Z"))).toBe(kstDate("2000-02-29"));
    expect(kstDateOf(at("2026-02-28T15:00:00Z"))).toBe(kstDate("2026-03-01"));
    expect(kstDateOf(at("2100-02-28T15:00:00Z"))).toBe(kstDate("2100-03-01"));
  });

  test("1987년부터 2030년까지 모든 자정의 앞뒤가 Temporal의 답과 같다", () => {
    expect(mismatches(aroundMidnights(1987, 2030))).toEqual([]);
  }, COMPARISON_TIMEOUT_MILLISECONDS);

  test("서머타임이 끝난 1988년과 정수로 세기 시작하는 시각의 앞뒤가 Temporal의 답과 같다", () => {
    const edges = ["1988-05-07T17:00:00Z", "1988-10-08T17:00:00Z", "1989-01-01T00:00:00Z"].flatMap((text) =>
      [-3_600_000, -1, 0, 1, 3_600_000].map((milliseconds) => at(text).add({ milliseconds })));
    expect(mismatches(edges)).toEqual([]);
    expect(mismatches(randomInstants("1987-01-01T00:00:00Z", "1990-01-01T00:00:00Z", 10_000))).toEqual([]);
  }, COMPARISON_TIMEOUT_MILLISECONDS);

  test("1950년부터 2400년까지 무작위 시각 5만 건이 Temporal의 답과 같다", () => {
    expect(mismatches(randomInstants("1950-01-01T00:00:00Z", "2400-01-01T00:00:00Z", 50_000))).toEqual([]);
  }, COMPARISON_TIMEOUT_MILLISECONDS);

  test("밀리초보다 작은 단위가 있어도 다음 날로 넘어가지 않는다", () => {
    const last = at("2026-12-31T14:59:59.999999999Z");
    expect(mismatches([last])).toEqual([]);
    expect(kstDateOf(last)).toBe(kstDate("2026-12-31"));
  });
});
