import { describe, expect, test } from "bun:test";
import { fixedClock, type Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { NOW, TODAY_START, TOMORROW_START, counts, readerOf, sido, sigungu } from "../testing/national-board-records";
import type { RegionCountRecord } from "./national-board-reader";
import { NationalBoardUnavailable } from "./national-day";
import { ReadNationalRegionCounts, regionCountTable } from "./read-region-counts";

/** 부천(1002)에서 나뉘었다가 다시 합쳐진 구(1003)는 eaT가 그만 쓰는 코드다. */
const CODES = [
  sido(1, "경기", "gyeonggi", [sigungu(1001, "수원시"), sigungu(1002, "부천시"), sigungu(1003, "부천시 원미구", false)]),
  sido(2, "경남", "south-gyeongsang", [sigungu(2001, "김해시")]),
  sido(3, "옛 시도", "north-gyeongsang", [], false),
];

const row = (sidoId: number | null, sigunguId: number | null, value: RegionCountRecord["counts"]): RegionCountRecord =>
  ({ sidoId: sidoId === null ? null : BigInt(sidoId), sigunguId: sigunguId === null ? null : BigInt(sigunguId), counts: value });

const labels = (table: ReturnType<typeof regionCountTable>) =>
  table.sidos.map((entry) => [entry.sido.label, entry.sigungus.map(({ sigungu: code, counts: value }) => `${code.label} ${value.notices}`)]);

describe("전국 현황판 지역 건수 표", () => {
  test("전국 수는 시도의 합에 지역 미표시를 더한 수이고, 시도 수는 시군구의 합에 시군구 미표시를 더한 수다", () => {
    const table = regionCountTable(CODES, [
      row(1, 1001, counts(3, 1, 5, 1)),
      row(1, null, counts(1)),
      row(2, 2001, counts(4, 2, 6, 2)),
      // 원천의 부모 관계로는 경남에 속하지 않는 시군구다. 경남 수에는 들어가고 타일은 없다.
      row(2, 1001, counts(0, 1, 1, 1)),
      row(null, null, counts(2, 0, 3)),
      // 사전에 없는 시도다. 버리지 않고 지역 미표시로 센다.
      row(9, 9001, counts(0, 5)),
    ]);

    expect(table.totals).toEqual(counts(10, 9, 15, 4));
    expect(table.unknownRegion).toEqual(counts(2, 5, 3));
    expect(table.sidos.map((entry) => [entry.sido.label, entry.counts])).toEqual([["경기", counts(4, 1, 5, 1)], ["경남", counts(4, 3, 7, 3)]]);
    expect(table.sidos.map((entry) => entry.unknownSigungu)).toEqual([counts(1), counts(0, 1, 1, 1)]);
  });

  test("소식이 없는 지역도 0건으로 남고, eaT가 그만 쓰는 코드는 오늘 소식이 있을 때만 남는다", () => {
    expect(labels(regionCountTable(CODES, []))).toEqual([["경기", ["수원시 0", "부천시 0"]], ["경남", ["김해시 0"]]]);
    expect(labels(regionCountTable(CODES, [row(1, 1003, counts(1)), row(3, null, counts(1))])))
      .toEqual([["경기", ["수원시 0", "부천시 0", "부천시 원미구 1"]], ["경남", ["김해시 0"]], ["옛 시도", []]]);
  });
});

describe("전국 현황판 지역 건수 읽기", () => {
  const execute = (rows: readonly RegionCountRecord[], firstOpeningDay?: (from: Temporal.Instant, until: Temporal.Instant) => Promise<{ dayStart: Temporal.Instant; openings: number } | null>) =>
    Effect.runPromise(new ReadNationalRegionCounts(readerOf({
      regionCodes: async () => CODES,
      regionCounts: async (window) => {
        expect([window.from.toString(), window.until.toString()]).toEqual([TODAY_START.toString(), TOMORROW_START.toString()]);
        return rows;
      },
      ...(firstOpeningDay === undefined ? {} : { firstOpeningDay }),
    }), fixedClock(NOW)).execute());

  test("오늘 개찰이 있으면 다음 개찰일을 찾지 않는다", async () => {
    const regions = await execute([row(1, 1001, counts(0, 0, 1))]);

    expect(String(regions.day)).toBe("2026-12-24");
    expect(regions.nextOpening).toBeNull();
  });

  test("오늘 개찰이 없으면 내일부터 14일 안에서 다음 개찰일을 찾고, 취소 공고만 있는 날은 다음 개찰일로 말하지 않는다", async () => {
    const asked: string[][] = [];
    const firstDay = (openings: number) => async (from: Temporal.Instant, until: Temporal.Instant) => {
      asked.push([from.toString(), until.toString()]);
      return { dayStart: TOMORROW_START, openings };
    };

    const next = (await execute([row(1, 1001, counts(1, 1))], firstDay(7))).nextOpening;
    expect([String(next?.day), next?.openings]).toEqual(["2026-12-25", 7]);
    expect((await execute([], firstDay(0))).nextOpening).toBeNull();
    expect((await execute([], async () => null)).nextOpening).toBeNull();
    expect(asked[0]).toEqual(["2026-12-24T15:00:00Z", "2027-01-07T15:00:00Z"]);
  });

  test("저장소를 읽지 못하면 빈 건수로 답하지 않고 503 실패다", async () => {
    const failed = new ReadNationalRegionCounts({ inSnapshot: async () => { throw new Error("연결 끊김"); } }, fixedClock(NOW));

    expect(await Effect.runPromise(Effect.flip(failed.execute()))).toBeInstanceOf(NationalBoardUnavailable);
  });
});
