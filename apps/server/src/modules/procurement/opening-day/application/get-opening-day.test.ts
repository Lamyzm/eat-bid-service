import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { floorGapPoints } from "./floor-gap-points";
import { GetOpeningDay, type OpeningDayAuctionRecord } from "./get-opening-day";
import type { OpeningDayGroupRecord, OpeningDayReader, OpeningDayRoundRecord } from "./opening-day-reader";
import { OpeningDayNotOnCalendar } from "./opening-day-window";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const baseRate = (value: string) => baseRelativeBidRate(canonicalDecimal(value, 4));
const OPENING = Temporal.Instant.from("2026-02-24T02:00:00Z");
const at = (minutes: number) => OPENING.add({ minutes });
const NO_POINTS = { aboveFloor: floorGapPoints(""), belowFloor: floorGapPoints("") };
const POINTS = { aboveFloor: floorGapPoints("0,80,120"), belowFloor: floorGapPoints("30") };

/** 명단과 낙찰까지 모두 관측한 공고다. 시험마다 다른 칸만 바꾼다. */
const round = (overrides: Partial<OpeningDayRoundRecord> = {}): OpeningDayRoundRecord => ({
  auctionAttemptId: 81n,
  scheduledOpeningAt: OPENING,
  organizationLabel: "가온중학교",
  title: "3월 식재료 구매",
  itemLabel: "농산물",
  sidoCodeValueId: 31n,
  sigunguCodeValueId: 32n,
  baseAmount: won("10000000.00"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  floorBaseRate: baseRate("89.8200"),
  awarded: true,
  sourceFailed: false,
  rosterObserved: true,
  bidderCount: 5,
  unobservedAmountCount: 1,
  belowFloorCount: 1,
  submittedPoints: POINTS,
  awardName: "업체 나",
  awardBaseRate: baseRate("89.8200"),
  awardAmount: won("8982060.00"),
  ...overrides,
});

function harness(options: {
  readonly rounds?: readonly OpeningDayRoundRecord[];
  readonly groups?: readonly OpeningDayGroupRecord[];
  readonly now?: Temporal.Instant;
  readonly fail?: boolean;
}) {
  const asked: Parameters<OpeningDayReader["find"]>[1][] = [];
  const reader: OpeningDayReader = {
    find: async (_snapshot, input) => {
      asked.push(input);
      if (options.fail === true) throw new Error("connection refused");
      return { lineage: null, groups: options.groups ?? [], rounds: options.rounds ?? [], regions: [] };
    },
  };
  const useCase = new GetOpeningDay(
    createUnitOfWork({ transaction: (work) => work({} as never) }), reader, fixedClock(options.now ?? at(60)));
  const run = (day = "2026-02-24", sidoCodeValueId: bigint | null = null) => Effect.runPromise(useCase.execute({ day, sidoCodeValueId }));
  return { asked, run };
}

const only = async (record: OpeningDayRoundRecord, now: Temporal.Instant): Promise<OpeningDayAuctionRecord> =>
  (await harness({ rounds: [record], now }).run()).auctions[0]!;

/** 개찰 전 공고문에 있는 칸 전부다. 칸을 늘리면 여기서 막혀, 그 칸을 마감 전에 내도 되는지 먼저 정하게 한다. */
const NOTICE_KEYS = [
  "auctionAttemptId", "baseAmount", "floorRate", "itemLabel", "organizationLabel", "scheduledOpeningAt", "sidoCodeValueId",
  "sigunguCodeValueId", "state", "title",
];

describe("개찰 하루의 공개 전 공고", () => {
  test("명단과 낙찰이 자료에 이미 있어도 예정 + 20분 전 공고에는 공고문의 칸만 있다", async () => {
    for (const [minutes, state] of [[-1, "scheduled"], [0, "roster-pending"], [19, "roster-pending"]] as const) {
      const auction = await only(round(), at(minutes));
      expect(auction.state).toBe(state);
      expect(Object.keys(auction).sort()).toEqual(NOTICE_KEYS);
    }
  });

  test("명단 대기와 유찰 공고에도 공고문의 칸만 있다", async () => {
    for (const [overrides, state] of [[{ awarded: false, rosterObserved: false }, "roster-pending"], [{ awarded: false, sourceFailed: true }, "failed"]] as const) {
      const auction = await only(round(overrides), at(60));
      expect(auction.state).toBe(state);
      expect(Object.keys(auction).sort()).toEqual(NOTICE_KEYS);
    }
  });

  test("시도별 건수도 공개 전 낙찰을 낙찰로 세지 않는다", async () => {
    const group = { sidoCodeValueId: 31n, scheduledOpeningAt: OPENING, awarded: true, sourceFailed: false, rosterObserved: true, count: 4 };
    const counts = async (minutes: number) => (await harness({ groups: [group], now: at(minutes) }).run()).bySido[0]!.counts;
    expect(await counts(-1)).toMatchObject({ scheduled: 4, awarded: 0 });
    expect(await counts(19)).toMatchObject({ "roster-pending": 4, awarded: 0 });
    expect(await counts(20)).toMatchObject({ "roster-pending": 0, awarded: 4 });
  });
});

describe("개찰 하루의 결과", () => {
  test("예정 + 20분이면 낙찰, 하한, 업체 수와 점을 낸다", async () => {
    const auction = await only(round(), at(20));
    if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
    expect(auction.award).toEqual({ name: "업체 나", baseRate: baseRate("89.8206") });
    expect(auction.result).toEqual({ floorBaseRate: baseRate("89.8200"), bidderCount: 5, unobservedAmountCount: 1, belowFloorCount: 1 });
    expect(auction.submittedPoints).toEqual(POINTS);
  });

  test("낙찰 줄에 금액이 없으면 환산해 둔 %를 쓰고, 단가 공고는 금액이 있어도 %가 없다", async () => {
    const converted = await only(round({ awardAmount: null }), at(20));
    const unitPrice = await only(round({ awardBaseRate: null }), at(20));
    if (converted.state !== "awarded" || unitPrice.state !== "awarded") throw new Error("낙찰이어야 한다");
    expect([converted.award.baseRate, unitPrice.award.baseRate]).toEqual([baseRate("89.8200"), null]);
  });

  test("명단을 받았지만 eaT 낙찰 표시가 없으면 결과 모름이고 점과 낙찰 칸이 없다", async () => {
    const auction = await only(round({ awarded: false, submittedPoints: NO_POINTS, awardName: null, awardBaseRate: null, awardAmount: null }), at(60));
    if (auction.state !== "unknown") throw new Error("결과 모름이어야 한다");
    expect(auction.result.bidderCount).toBe(5);
    expect(auction).not.toHaveProperty("award");
    expect(auction).not.toHaveProperty("submittedPoints");
  });

  test("하한을 옮길 수 없는 공고는 하한미달 수를 모른다고 내고 업체 수는 그대로 낸다", async () => {
    const auction = await only(round({ floorBaseRate: null, submittedPoints: NO_POINTS }), at(60));
    if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
    expect(auction.result).toEqual({ floorBaseRate: null, bidderCount: 5, unobservedAmountCount: 1, belowFloorCount: null });
  });

  test("낙찰은 났는데 명단 줄이 없으면 업체 수를 0이 아니라 모름으로 낸다", async () => {
    const auction = await only(
      round({ rosterObserved: false, bidderCount: 0, unobservedAmountCount: 0, belowFloorCount: 0, submittedPoints: NO_POINTS, awardName: null, awardAmount: null }),
      at(60),
    );
    if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
    expect(auction.result).toEqual({ floorBaseRate: baseRate("89.8200"), bidderCount: null, unobservedAmountCount: null, belowFloorCount: null });
    expect(auction.award).toEqual({ name: null, baseRate: baseRate("89.8200") });
  });
});

describe("개찰 하루 조회의 입력과 실패", () => {
  test("KST 하루를 시각 구간으로 넘기고 고른 시도를 그대로 묻는다", async () => {
    const { asked, run } = harness({});
    const record = await run("2026-02-24", 31n);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.openedFrom.toString()).toBe("2026-02-23T15:00:00Z");
    expect(asked[0]!.openedBefore.toString()).toBe("2026-02-24T15:00:00Z");
    expect(asked[0]!.sidoCodeValueId).toBe(31n);
    expect(record.day).toBe("2026-02-24" as typeof record.day);
    expect(record.sidoCodeValueId).toBe(31n);
  });

  test("달력에 없는 날과 PostgreSQL이 담지 못하는 0년의 날은 읽기 전에 거절한다", async () => {
    const { asked, run } = harness({});
    // 0001-01-01의 KST 시작은 UTC로 0년 12월 31일이다.
    for (const day of ["2026-02-30", "0001-01-01", "0000-06-01"]) {
      await expect(run(day).catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(/calendar/i);
    }
    expect(asked).toHaveLength(0);
    expect(new OpeningDayNotOnCalendar(null).code).toBe("VALIDATION_ERROR");
  });

  test("개찰일 목록의 첫날까지만 열고 그보다 이른 날은 읽기 전에 거절한다", async () => {
    const { asked, run } = harness({ now: Temporal.Instant.from("2026-02-24T14:59:59Z") });
    // 목록은 오늘을 넣어 366일이다.
    expect<string>((await run("2025-02-24")).day).toBe("2025-02-24");
    expect(asked).toHaveLength(1);
    await expect(run("2025-02-23").catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(/before the first listed day 2025-02-24/);
    // KST 자정이 지나면 첫날도 하루 옮겨 간다.
    const next = harness({ now: Temporal.Instant.from("2026-02-24T15:00:00Z") });
    await expect(next.run("2025-02-24").catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(/2025-02-25/);
    expect([asked.length, next.asked.length]).toEqual([1, 0]);
  });

  test("읽기가 실패하면 빈 하루가 아니라 의존성 실패다", async () => {
    const { run } = harness({ fail: true });
    await expect(run().catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(new RegExp(new ProcurementDependencyUnavailable(null).message));
  });
});
