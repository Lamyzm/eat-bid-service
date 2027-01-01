import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { operatorFirmListV1Operations } from "./firm-list.operations";
import { operatorFirmListRuleCommandSchema, operatorListedFirmSchema, operatorRecommendableBidsQuerySchema } from "./firm-list.resource";

const at = "2027-01-02T01:00:00Z";
// 예시 값이다. 실제 기준은 운영자가 화면에서 적는다.
const rule = {
  minimumBidCount: 7,
  minimumAverageAwardCount: "1.5",
  awardShareBelow: { value: "0.500000", unit: "ratio" },
  activeWithinDays: 31,
  highBidFloorMultiplier: "1.2000",
  singleSeatShare: { value: "0.750000", unit: "ratio" },
  excludedAreaCodeValueIds: ["900"],
  recommendableShareBelow: { value: "0.300000", unit: "ratio" },
} as const;
const firm = {
  supplierPartyId: "42",
  supplierLabel: "예시푸드",
  bidCount: 120,
  awardedCount: 1,
  averageAwardCount: "3.0",
  nextRankCount: 2,
  belowFloorCount: 30,
  awardedAmount: { amount: "1234567.00", currency: "KRW" },
  lastOpenedOn: "2026-12-30",
  highBids: { bidCount: 10, awardedCount: 0 },
  mainAreaCodeValueId: "900",
  items: { kind: "known", items: ["육류", "가금류"] },
  standing: { bidsMany: true, awardedFew: true, awardedPercentOfAverage: 33 },
  setAside: ["customer", "declined"],
} as const;

describe("운영자 업체 목록 공개 계약", () => {
  test("업체 한 줄은 아직 세지 못한 것을 0이 아니라 null로 싣는다", () => {
    expect<unknown>(operatorListedFirmSchema.parse(firm)).toEqual(firm);
    const unknown = {
      ...firm,
      supplierLabel: null, awardedAmount: null, highBids: null, mainAreaCodeValueId: null, items: { kind: "unknown" }, standing: null, setAside: [],
    } as const;
    expect<unknown>(operatorListedFirmSchema.parse(unknown)).toEqual(unknown);
    expect(operatorListedFirmSchema.safeParse({ ...firm, standing: { ...firm.standing, awardedFew: null, awardedPercentOfAverage: null } }).success).toBe(true);
    for (const wrong of [
      // 평균은 서버가 한 번만 반올림한 소수 첫째 자리 글이다.
      { ...firm, averageAwardCount: "3" },
      { ...firm, averageAwardCount: "3.04" },
      { ...firm, items: { kind: "known", items: [] } },
      { ...firm, setAside: ["연락함"] },
      { ...firm, businessNumber: "900-00-10023" },
    ]) {
      expect(operatorListedFirmSchema.safeParse(wrong).success).toBe(false);
    }
  });

  test("기준은 가르지 못하는 0과 하한율 그대로인 배수를 받지 않는다", () => {
    expect<unknown>(operatorFirmListRuleCommandSchema.parse(rule)).toEqual(rule);
    expect(operatorFirmListRuleCommandSchema.safeParse({ ...rule, excludedAreaCodeValueIds: [] }).success).toBe(true);
    expect(operatorFirmListRuleCommandSchema.safeParse({ ...rule, recommendableShareBelow: null }).success).toBe(true);
    for (const wrong of [
      { ...rule, minimumBidCount: 0 },
      { ...rule, minimumAverageAwardCount: "0.0" },
      { ...rule, awardShareBelow: { value: "0.000000", unit: "ratio" } },
      { ...rule, awardShareBelow: { value: "50.000000", unit: "percentage-points" } },
      { ...rule, activeWithinDays: 367 },
      { ...rule, highBidFloorMultiplier: "1.0000" },
      { ...rule, excludedAreaCodeValueIds: ["예시도/예시시"] },
      { ...rule, changedByPrincipalId: "1" },
      // 기준 전체를 바꾸는 명령이라 빠진 기준을 전 값으로 메우지 않는다.
      { ...rule, recommendableShareBelow: undefined },
      { ...rule, recommendableShareBelow: { value: "0.000000", unit: "ratio" } },
    ]) {
      expect(operatorFirmListRuleCommandSchema.safeParse(wrong).success).toBe(false);
    }
  });

  test("목록 응답은 센 build가 없는 상태와 기준을 적지 않은 상태를 담는다", () => {
    const schema = operatorFirmListV1Operations.getOperatorFirmList.successResponses[200].schema;
    const lineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
    const empty = { period: null, lineage, rule: null, countedHighBidFloorMultiplier: null, areas: [], firms: [], asOf: at };
    expect(schema.parse(empty)).toEqual(empty);
    const filled = {
      ...empty,
      period: { fromKst: "2026-01-01", throughKst: "2026-12-31" },
      rule: { ...rule, changedAt: at },
      countedHighBidFloorMultiplier: "1.2000",
      areas: [{ codeValueId: "900", scheme: "eat:eligibility-area", code: "900", label: "예시도/예시시" }],
      firms: [firm],
    };
    expect<unknown>(schema.parse(filled)).toEqual(filled);
  });

  test("추천을 받을 수 있는 공고의 수와 기준은 물은 요청에만 있어 없는 응답도 읽는다", () => {
    const counted = { ...firm, recommendableBids: { bidCount: 40, unknownFloorBidCount: 1 }, setAside: ["few-recommendable"] };
    expect<unknown>(operatorListedFirmSchema.parse(counted)).toEqual(counted);
    expect(operatorListedFirmSchema.safeParse({ ...firm, recommendableBids: null }).success).toBe(true);
    expect("recommendableBids" in operatorListedFirmSchema.parse(firm)).toBe(false);
    const { recommendableShareBelow: _, ...before } = rule;
    const { schema } = operatorFirmListV1Operations.getOperatorFirmList.successResponses[200];
    expect(schema.shape.rule.safeParse({ ...before, changedAt: at }).success).toBe(true);
    expect(operatorRecommendableBidsQuerySchema.safeParse({}).success).toBe(true);
    expect(operatorRecommendableBidsQuerySchema.safeParse({ include: "phone" }).success).toBe(false);
  });

  test("업체들의 지역이 한 번에 고를 수 있는 지역 수보다 많아도 목록을 낸다", () => {
    const areas = Array.from({ length: maxEligibilityAreaSelection + 1 }, (_, index) => {
      const code = String(901 + index);
      return { codeValueId: code, scheme: "eat:eligibility-area", code, label: `예시도/예시${code}시` };
    });
    expect(operatorFirmListV1Operations.getOperatorFirmList.successResponses[200].schema.shape.areas.safeParse(areas).success).toBe(true);
  });

  test("두 operation이 업체 검색과 다른 운영자 경로에 서고 공개 registry와 응답 시간 표에 실린다", () => {
    const { getOperatorFirmList, setOperatorFirmListRule } = operatorFirmListV1Operations;
    expect(getOperatorFirmList.buildPath({})).toBe("/api/v1/operator/firm-list");
    expect(setOperatorFirmListRule.buildPath({})).toBe("/api/v1/operator/firm-list/rule");
    for (const operation of Object.values(operatorFirmListV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe(operation.method === "get" ? "operator" : "write");
    }
  });
});
