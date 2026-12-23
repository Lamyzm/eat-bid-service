import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myResultPeriodsQuerySchema, myResultPeriodsV1Operations } from "./result-periods.operations";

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
});
