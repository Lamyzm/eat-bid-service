import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myResultPeriodsQuerySchema, myResultPeriodsV1Operations } from "./result-periods.operations";
import { maxResultPoints, myResultPeriodsV1ResponseSchema, resultNearMissWithinPp } from "./result-periods.response";

const periods = myResultPeriodsV1Operations.getMyResultPeriods;
const parse = (query: unknown) => periods.querySchema.safeParse(query);

describe("결과 기간 집계 operation 계약", () => {
  test("공개 registry가 기간 집계를 한 번만 갖고 analysis 등급으로 선언한다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "getMyResultPeriods");
    expect(found.length).toBe(1);
    expect(operationBudgets.getMyResultPeriods?.tier).toBe("analysis");
  });

  test("달 구간을 보내지 않는 요청은 구간이 생기기 전과 같은 query다", () => {
    expect(parse(undefined)).toMatchObject({ success: true, data: {} });
    expect(parse({ businessId: "3" })).toMatchObject({ success: true, data: { businessId: ["3"] } });
    expect(periods.buildPath({ path: undefined, query: {} })).toBe("/api/v1/me/result-periods");
  });

  test("달 구간은 opt-in이고 한쪽만 보내도 되며 양끝이 같은 달이어도 된다", () => {
    expect(parse({ fromMonth: "2026-01", throughMonth: "2026-12" }).success).toBe(true);
    expect(parse({ fromMonth: "2025-12" }).success).toBe(true);
    expect(parse({ throughMonth: "2019-12" }).success).toBe(true);
    expect(parse({ fromMonth: "2026-11", throughMonth: "2026-11" }).success).toBe(true);
    // 기록에 걸친 구간의 기록 밖 달은 계약이 막지 않는다. 서버가 기록 구간 안으로 바꿔 세고 센 구간을 응답에 싣는다.
    expect(parse({ fromMonth: "2017-01", throughMonth: "2017-12" }).success).toBe(true);
    expect(parse({ fromMonth: "2016-01", throughMonth: "2030-12" }).success).toBe(true);
    expect(parse({ fromMonth: "2030-01" }).success).toBe(true);
    expect(periods.buildPath({ path: undefined, query: { fromMonth: "2026-01", throughMonth: "2026-12" } }))
      .toBe("/api/v1/me/result-periods?fromMonth=2026-01&throughMonth=2026-12");
  });

  test("시간순이 아닌 구간·기록 첫 달보다 앞에서 끝나는 구간·YYYY-MM이 아닌 달은 400 대상이다", () => {
    const reversed = myResultPeriodsQuerySchema.safeParse({ fromMonth: "2026-12", throughMonth: "2026-01" });
    expect(reversed.success).toBe(false);
    expect(reversed.error?.issues.map((issue) => issue.path.join("."))).toEqual(["throughMonth"]);
    expect(parse({ throughMonth: "2017-11" }).success).toBe(false);
    expect(parse({ fromMonth: "2016-01", throughMonth: "2017-05" }).success).toBe(false);
    expect(parse({ fromMonth: "2026-1" }).success).toBe(false);
    expect(parse({ throughMonth: "2026-13" }).success).toBe(false);
    expect(parse({ fromMonth: "2026-01-01" }).success).toBe(false);
    expect(parse({ month: "2026-01" }).success).toBe(false);
  });

  test("날짜별 숫자의 달은 opt-in이고 센 구간 안이어야 하며 밖이면 400 대상이다", () => {
    expect(parse({ daysOfMonth: "2026-11" }).success).toBe(true);
    expect(parse({ fromMonth: "2026-01", throughMonth: "2026-12", daysOfMonth: "2026-01" }).success).toBe(true);
    expect(parse({ fromMonth: "2026-01", throughMonth: "2026-12", daysOfMonth: "2026-12" }).success).toBe(true);
    const outside = myResultPeriodsQuerySchema.safeParse({ fromMonth: "2026-01", throughMonth: "2026-06", daysOfMonth: "2026-07" });
    expect(outside.success).toBe(false);
    expect(outside.error?.issues.map((issue) => issue.path.join("."))).toEqual(["daysOfMonth"]);
    expect(parse({ fromMonth: "2026-03", daysOfMonth: "2026-02" }).success).toBe(false);
    expect(parse({ daysOfMonth: "2017-11" }).success).toBe(false);
    expect(parse({ fromMonth: "2016-01", daysOfMonth: "2017-05" }).success).toBe(false);
    expect(parse({ daysOfMonth: "2026-11-01" }).success).toBe(false);
    expect(periods.buildPath({ path: undefined, query: { daysOfMonth: "2026-11" } })).toBe("/api/v1/me/result-periods?daysOfMonth=2026-11");
  });

  test("덧붙일 칸은 include로 고르고 점의 방식 값은 점과 함께만 고른다(#1244)", () => {
    expect(parse({ include: "won-amount" })).toMatchObject({ success: true, data: { include: ["won-amount"] } });
    expect(parse({ include: ["won-amount", "near-miss"] }).success).toBe(true);
    expect(parse({ include: ["points", "point-methods"] }).success).toBe(true);
    const orphan = myResultPeriodsQuerySchema.safeParse({ include: "point-methods" });
    expect(orphan.success).toBe(false);
    expect(orphan.error?.issues.map((issue) => issue.path.join("."))).toEqual(["include"]);
    expect(parse({ include: "replay" }).success).toBe(false);
    expect(periods.buildPath({ path: undefined, query: { include: ["won-amount", "near-miss"] } }))
      .toBe("/api/v1/me/result-periods?include=won-amount&include=near-miss");
  });

  test("덧붙인 칸은 optional이고 놓친 공고의 기준과 점 한도를 계약이 갖는다(#1244)", () => {
    const figures = { entered: 3, won: 1, aboveFloor: 1, belowFloor: 1, failed: 0, unknown: 0, rosterPending: 0, replay: { kind: "none" } };
    const span = { fromMonth: "2026-11", throughMonth: "2026-11" };
    const meta = { asOf: "2026-12-03T03:00:00Z", calculationVersion: "periods-2", roundSummaryBuildId: "601", replayBuild: null };
    const base = {
      ...span, months: [{ month: "2026-11", figures }], years: [{ ...span, figures }], total: { ...span, figures },
      reports: [{ month: "2026-11", report: { kind: "not-issued" } }], businesses: [], meta,
    };
    expect(myResultPeriodsV1ResponseSchema.parse(base)).toEqual(base);
    const withAmount = { ...figures, wonAmount: { amount: "900000.00", currency: "KRW" } };
    const closest = {
      auctionId: "8001", openedAt: "2026-11-10T02:00:00Z", organization: { organizationId: "41", label: "다래초등학교" },
      gap: { value: "0.0420", unit: "percentage-points" },
    };
    const rate = (value: string) => ({ value, unit: "percentage-points" });
    const full = {
      ...base,
      months: [{ month: "2026-11", figures: withAmount }],
      nearMiss: { months: [{ month: "2026-11", within: 1, closest }], years: [{ ...span, within: 1, closest }], total: { ...span, within: 1, closest } },
      points: {
        total: 1,
        rows: [{
          auctionId: "8001", openedAt: "2026-11-10T02:00:00Z", result: "above-floor", floor: rate("88.1000"), winning: rate("89.2000"),
          own: rate("89.2420"), near: true,
          mine: [{
            businessId: "3", rate: rate("89.2420"), result: "above-floor",
            methods: { selected: { rate: rate("89.1000"), won: true, belowFloor: false }, k2: null, b0: null, v6: null },
          }],
        }],
      },
    };
    expect(myResultPeriodsV1ResponseSchema.parse(full)).toEqual(full);
    expect(myResultPeriodsV1ResponseSchema.safeParse({ ...full, nearMiss: { ...full.nearMiss, total: { ...span, within: 1 } } }).success).toBe(false);
    expect(resultNearMissWithinPp).toBe("0.1000");
    expect(maxResultPoints).toBe(3000);
  });
});
