import { describe, expect, test } from "bun:test";

import { effectiveOperationBudget, operationBudgets, operationBudgetTiers } from "./operation-budgets";
import { publicHttpOperationRegistry } from "../api/registry";

describe("operation 성능 기준 선언(ADR 0125)", () => {
  test("공개 registry의 모든 operation에 성능 기준이 선언돼 있다", () => {
    const missing = publicHttpOperationRegistry
      .map((operation) => operation.operationId)
      .filter((operationId) => operationBudgets[operationId] === undefined);
    expect(missing).toEqual([]);
  });

  test("registry에 없는 operationId의 기준은 남지 않는다", () => {
    const known = new Set(publicHttpOperationRegistry.map((operation) => operation.operationId));
    expect(Object.keys(operationBudgets).filter((operationId) => !known.has(operationId))).toEqual([]);
  });

  test("쓰기 method operation은 읽기 등급을 받지 않는다", () => {
    // POST로 읽는 두 조회(지역 미리보기·내 투찰 관측)는 body가 길어 POST일 뿐 읽기다. 그 밖의 쓰기 method는 write·operator 등급이다.
    const postReads = new Set(["previewRegionCoverage", "findMyBidObservations"]);
    const misfiled = publicHttpOperationRegistry
      .filter((operation) => operation.method !== "get" && !postReads.has(operation.operationId))
      .filter((operation) => !["write", "operator"].includes(operationBudgets[operation.operationId]?.tier ?? ""))
      .map((operation) => operation.operationId);
    expect(misfiled).toEqual([]);
  });

  test("허용은 등급 숫자보다 커야 하고 고칠 issue와 이유를 갖는다", () => {
    for (const [operationId, budget] of Object.entries(operationBudgets)) {
      if (budget.exceeds === undefined) continue;
      const spec = operationBudgetTiers[budget.tier];
      expect(budget.exceeds.statements !== undefined || budget.exceeds.estimatedRowsRead !== undefined, operationId).toBe(true);
      if (budget.exceeds.statements !== undefined) expect(budget.exceeds.statements, operationId).toBeGreaterThan(spec.maxStatements);
      if (budget.exceeds.estimatedRowsRead !== undefined) {
        expect(budget.exceeds.estimatedRowsRead, operationId).toBeGreaterThan(spec.maxEstimatedRowsRead);
      }
      expect(budget.exceeds.reason.trim().length, operationId).toBeGreaterThan(0);
    }
  });

  test("기준이 없는 id를 물으면 조용히 기본값을 주지 않고 멈춘다", () => {
    expect(() => effectiveOperationBudget("noSuchOperation")).toThrow("성능 기준이 선언되지 않은 operation");
    expect(effectiveOperationBudget("getCurrentSession").tier).toBe("session");
  });
});
