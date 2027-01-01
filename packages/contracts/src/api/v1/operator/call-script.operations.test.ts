import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorCallScriptV1Operations } from "./call-script.operations";
import { operatorCallScriptSchema, setOperatorCallScriptCommandSchema } from "./call-script.resource";

// 예시 글이다. 실제 글은 저장소에 적지 않는다.
const script = {
  steps: [{ title: "첫째", text: "예시 문장 {업체}" }],
  replies: [{ heard: "예시 대답", text: "예시 답", result: "refused" }, { heard: "다른 대답", text: "다른 답", result: null }],
} as const;

describe("운영자 통화 글 공개 계약", () => {
  test("차례대로 하는 말은 하나 이상이고, 빈 글과 통화 결과가 아닌 값을 받지 않는다", () => {
    expect<unknown>(operatorCallScriptSchema.parse(script)).toEqual(script);
    expect(operatorCallScriptSchema.safeParse({ ...script, replies: [] }).success).toBe(true);
    for (const wrong of [
      { ...script, steps: [] },
      { ...script, steps: [{ title: "첫째", text: "  " }] },
      { ...script, steps: Array.from({ length: 7 }, () => script.steps[0]) },
      { ...script, replies: [{ ...script.replies[0], result: "sold" }] },
      { ...script, replies: [{ heard: "예시 대답", text: "예시 답" }] },
    ]) {
      expect(operatorCallScriptSchema.safeParse(wrong).success).toBe(false);
    }
  });

  test("저장할 때 고치기 시작한 글의 번호를 반드시 밝힌다", () => {
    expect(setOperatorCallScriptCommandSchema.safeParse({ basedOnChangeId: null, script }).success).toBe(true);
    expect(setOperatorCallScriptCommandSchema.safeParse({ basedOnChangeId: "3", script }).success).toBe(true);
    expect(setOperatorCallScriptCommandSchema.safeParse({ script }).success).toBe(false);
  });

  test("아직 쓰지 않은 글은 null이고, 두 operation이 공개 registry와 응답 시간 표에 실린다", () => {
    const { getOperatorCallScript, setOperatorCallScript } = operatorCallScriptV1Operations;
    expect(getOperatorCallScript.successResponses[200].schema.parse({ current: null })).toEqual({ current: null });
    expect(getOperatorCallScript.buildPath({})).toBe("/api/v1/operator/call-script");
    expect(setOperatorCallScript.buildPath({})).toBe("/api/v1/operator/call-script");
    for (const operation of Object.values(operatorCallScriptV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe(operation.method === "get" ? "operator" : "write");
    }
  });
});
