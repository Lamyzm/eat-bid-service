import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorBusinessAreaV1Operations } from "./business-area.operations";
import { maxOperatorUnsetBusinesses, setOperatorBusinessAreasCommandSchema } from "./business-area.resource";

const gimhae = { codeValueId: "15653", scheme: "eat:eligibility-area", code: "15653", label: "경남/김해시" };

describe("운영자 사업장 지역 공개 계약", () => {
  test("지역 바꾸기는 숫자 code value id만 받는다 — 이름·행위자는 받지 않는다", () => {
    expect(setOperatorBusinessAreasCommandSchema.parse({ codeValueIds: ["15653"] })).toEqual({ codeValueIds: ["15653"] });
    expect(setOperatorBusinessAreasCommandSchema.parse({ codeValueIds: [] })).toEqual({ codeValueIds: [] });
    expect(setOperatorBusinessAreasCommandSchema.safeParse({ codeValueIds: ["경남/김해시"] }).success).toBe(false);
    expect(setOperatorBusinessAreasCommandSchema.safeParse({ codeValueIds: ["1"], actorPrincipalId: "1" }).success).toBe(false);
  });

  test("사업장 지역 응답은 출처 셋 가운데 하나와 지역 참조를 싣고 왕복한다", () => {
    const schema = operatorBusinessAreaV1Operations.getOperatorBusinessAreas.successResponses[200].schema;
    const response = {
      workspaceId: "5",
      businesses: [
        { registeredBusinessId: "10", source: "operator", eligibilityAreas: [gimhae] },
        { registeredBusinessId: "11", source: "unset", eligibilityAreas: [] },
      ],
      asOf: "2026-12-10T01:00:00Z",
    };
    expect(schema.parse(response)).toEqual(response);
    expect(schema.safeParse({ ...response, businesses: [{ ...response.businesses[0], source: "user" }] }).success).toBe(false);
  });

  test("지역 모르는 사업장 목록은 상한을 넘으면 잘렸다고 말한다", () => {
    const schema = operatorBusinessAreaV1Operations.listOperatorUnsetBusinesses.successResponses[200].schema;
    const item = {
      workspaceId: "5",
      registeredBusinessId: "11",
      businessNumber: "9000000016",
      registeredAt: "2026-12-10T00:00:00Z",
      label: null,
      supplier: "unobserved",
    };
    expect(schema.parse({ items: [item], truncated: false, asOf: "2026-12-10T01:00:00Z" }).items).toHaveLength(1);
    expect(schema.safeParse({
      items: Array.from({ length: maxOperatorUnsetBusinesses + 1 }, () => item),
      truncated: true,
      asOf: "2026-12-10T01:00:00Z",
    }).success).toBe(false);
  });

  test("세 operation이 공개 registry에 운영자 resource로 실린다", () => {
    const ids = new Set(publicHttpOperationRegistry.map((operation) => operation.operationId));
    for (const id of ["getOperatorBusinessAreas", "setOperatorBusinessAreas", "listOperatorUnsetBusinesses"]) {
      expect(ids.has(id)).toBe(true);
    }
  });
});
