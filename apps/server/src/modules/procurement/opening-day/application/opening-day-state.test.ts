import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { countStatesBySido, openingDayStateOf, type OpeningDayStateFacts } from "./opening-day-state";

const OPENING = Temporal.Instant.from("2026-02-24T02:00:00Z");
const facts = (overrides: Partial<OpeningDayStateFacts> = {}): OpeningDayStateFacts =>
  ({ scheduledOpeningAt: OPENING, awarded: false, sourceFailed: false, rosterObserved: false, ...overrides });
const stateAt = (minutes: number, overrides: Partial<OpeningDayStateFacts> = {}) => openingDayStateOf(facts(overrides), OPENING.add({ minutes }));

describe("개찰 공고의 상태", () => {
  test("시각 판정이 관측보다 먼저라 공개 전에는 유찰도 낙찰도 말하지 않는다", () => {
    for (const observed of [{ awarded: true, rosterObserved: true }, { sourceFailed: true }]) {
      expect(stateAt(-1, observed)).toBe("scheduled");
      expect(stateAt(0, observed)).toBe("roster-pending");
      expect(stateAt(19, observed)).toBe("roster-pending");
    }
  });

  test("공개 뒤에는 낙찰 결정, eaT 유찰, 명단 유무 순으로 정한다", () => {
    expect(stateAt(20, { awarded: true, sourceFailed: true, rosterObserved: true })).toBe("awarded");
    expect(stateAt(20, { sourceFailed: true, rosterObserved: true })).toBe("failed");
    expect(stateAt(20, { rosterObserved: true })).toBe("unknown");
  });

  test("명단이 비어 있기만 한 공고를 유찰이라 하지 않고 명단 대기로 둔다", () => {
    expect(stateAt(20)).toBe("roster-pending");
    expect(stateAt(60 * 24 * 30)).toBe("roster-pending");
  });
});

describe("시도별 상태 건수", () => {
  const group = (sidoCodeValueId: bigint | null, count: number, overrides: Partial<OpeningDayStateFacts> = {}) =>
    ({ ...facts(overrides), sidoCodeValueId, count });

  test("시도마다 상태별로 더하고 공고가 많은 시도부터, 모르는 지역을 마지막에 놓는다", () => {
    const counts = countStatesBySido([
      group(null, 90, { rosterObserved: true }),
      group(32n, 2, { awarded: true }),
      group(31n, 3, { awarded: true }),
      group(31n, 1, { sourceFailed: true }),
      group(33n, 2),
    ], OPENING.add({ minutes: 60 }));
    expect(counts.map((sido) => sido.sidoCodeValueId)).toEqual([31n, 32n, 33n, null]);
    expect(counts[0]!.counts).toEqual({ scheduled: 0, "roster-pending": 0, failed: 1, awarded: 3, unknown: 0 });
    expect(counts[3]!.counts.unknown).toBe(90);
  });

  test("묶음이 들어온 순서가 달라도 같은 순서로 낸다", () => {
    const groups = [group(31n, 2), group(32n, 2), group(null, 1)];
    const asOf = OPENING.add({ minutes: 60 });
    expect(countStatesBySido([...groups].reverse(), asOf)).toEqual(countStatesBySido(groups, asOf));
  });
});
