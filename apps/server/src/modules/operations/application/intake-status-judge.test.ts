import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { judgeIntakeLane } from "./intake-status-judge";
import { IntakeStatusUnavailable, ReadIntakeStatus } from "./intake-status";
import type { IntakeJudgeWindowRecord, IntakeLaneRecord, IntakeStatusRecord } from "./intake-status-reader";

// 2026-12-14(월) 10:30 KST. 업무 시간과 poll-open 판정 창(평일 9~16시) 안이다.
const mondayMorning = Temporal.Instant.from("2026-12-14T01:30:00Z");
const pollOpen: IntakeJudgeWindowRecord = { mode: "poll-open", judgeWeekdaysOnly: true, judgeStartHour: 9, judgeEndHour: 16 };

function lane(input: Partial<IntakeLaneRecord> = {}): IntakeLaneRecord {
  return { lane: "notices", modes: [pollOpen], lastPublishedAt: null, runningSince: null, ...input };
}

function minutesBefore(now: Temporal.Instant, minutes: number): Temporal.Instant {
  return now.subtract({ minutes });
}

describe("수집 상태 판정 표(시계 주입)", () => {
  test("마지막 발행이 29분 전이고 도는 회차가 없으면 fresh", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 29) }), mondayMorning)).toBe("fresh");
  });

  test("마지막 발행이 정확히 30분 전이고 도는 회차가 없으면 late", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 30) }), mondayMorning)).toBe("late");
  });

  test("발행 기록이 한 번도 없고 도는 회차도 없으면 late", () => {
    expect(judgeIntakeLane(lane({}), mondayMorning)).toBe("late");
  });

  test("끝난 회차가 30분 넘게 없어도 도는 회차가 89분째면 collecting", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 120), runningSince: minutesBefore(mondayMorning, 89) }), mondayMorning)).toBe("collecting");
  });

  test("도는 회차가 정확히 90분째이고 끝난 회차가 30분 넘게 없으면 late", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 120), runningSince: minutesBefore(mondayMorning, 90) }), mondayMorning)).toBe("late");
  });

  test("도는 회차가 90분을 넘어도 다른 모드가 방금 발행했으면 fresh", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 5), runningSince: minutesBefore(mondayMorning, 100) }), mondayMorning)).toBe("fresh");
  });

  test("방금 발행했고 새 회차가 돌기 시작했으면 collecting", () => {
    expect(judgeIntakeLane(lane({ lastPublishedAt: minutesBefore(mondayMorning, 3), runningSince: minutesBefore(mondayMorning, 1) }), mondayMorning)).toBe("collecting");
  });

  test("갈래를 이루는 수집 기준 행이 없으면 unknown", () => {
    expect(judgeIntakeLane(lane({ modes: [], lastPublishedAt: minutesBefore(mondayMorning, 1) }), mondayMorning)).toBe("unknown");
  });

  test("업무 시간(07~21시 KST) 밖에는 오래 멈춰도 late를 내지 않는다", () => {
    const always: IntakeJudgeWindowRecord = { mode: "poll-open", judgeWeekdaysOnly: false, judgeStartHour: null, judgeEndHour: null };
    // 2026-12-14(월) 06:59 KST와 21:00 KST.
    const early = Temporal.Instant.from("2026-12-13T21:59:00Z");
    const night = Temporal.Instant.from("2026-12-14T12:00:00Z");
    const stale = lane({ modes: [always], lastPublishedAt: Temporal.Instant.from("2026-12-12T00:00:00Z") });
    expect(judgeIntakeLane(stale, early)).toBe("fresh");
    expect(judgeIntakeLane(stale, night)).toBe("fresh");
    // 07:00 KST는 업무 시간 안이다.
    expect(judgeIntakeLane(stale, Temporal.Instant.from("2026-12-13T22:00:00Z"))).toBe("late");
  });

  test("수집 기준 행의 판정 창 밖(주말·첫 예약 전 아침)에는 late를 내지 않는다", () => {
    const stale = lane({ lastPublishedAt: Temporal.Instant.from("2026-12-11T10:50:00Z") });
    // 2026-12-12(토) 12:00 KST: 평일만 보는 poll-open은 창 밖이다.
    expect(judgeIntakeLane(stale, Temporal.Instant.from("2026-12-12T03:00:00Z"))).toBe("fresh");
    // 2026-12-14(월) 08:30 KST: 업무 시간 안이지만 판정 창(9시~) 전이다.
    expect(judgeIntakeLane(stale, Temporal.Instant.from("2026-12-13T23:30:00Z"))).toBe("fresh");
    // 개찰 결과 갈래처럼 모드가 둘이면 하나라도 창 안일 때 낸다.
    const results = lane({
      lane: "results",
      modes: [{ mode: "poll-results", judgeWeekdaysOnly: true, judgeStartHour: 9, judgeEndHour: 12 }, pollOpen],
      lastPublishedAt: Temporal.Instant.from("2026-12-14T04:00:00Z"),
    });
    // 2026-12-14(월) 14:00 KST: poll-results 창은 지났고 poll-open 창 안이다.
    expect(judgeIntakeLane(results, Temporal.Instant.from("2026-12-14T05:00:00Z"))).toBe("late");
  });
});

describe("수집 표지 use case", () => {
  const record: IntakeStatusRecord = {
    notices: lane({ lastPublishedAt: minutesBefore(mondayMorning, 10) }),
    results: lane({ lane: "results", runningSince: minutesBefore(mondayMorning, 5) }),
    visible: { openAuctionBuildId: 7n, roundSummaryBuildId: null, noticesThrough: null, resultsThrough: null },
  };

  test("주입된 시계 한 시각으로 원장을 읽고 같은 시각으로 갈래를 판정한다", async () => {
    let readAt: Temporal.Instant | undefined;
    const useCase = new ReadIntakeStatus({ read: async (asOf) => { readAt = asOf; return record; } }, fixedClock(mondayMorning));
    const status = await Effect.runPromise(useCase.execute());
    expect(readAt?.equals(mondayMorning)).toBe(true);
    expect(status.asOf.equals(mondayMorning)).toBe(true);
    expect(status.notices.state).toBe("fresh");
    expect(status.results.state).toBe("collecting");
    expect(status.visible.openAuctionBuildId).toBe(7n);
  });

  test("원장을 읽지 못하면 추측하지 않고 DEPENDENCY_UNAVAILABLE 실패로 올린다", async () => {
    const useCase = new ReadIntakeStatus({ read: async () => { throw new Error("connection refused"); } }, fixedClock(mondayMorning));
    const failure = await Effect.runPromise(Effect.flip(useCase.execute()));
    expect(failure).toBeInstanceOf(IntakeStatusUnavailable);
    expect(failure.code).toBe("DEPENDENCY_UNAVAILABLE");
  });
});
