import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorNumberLinkV1Operations } from "./number-link.operations";
import {
  designateLearnedFirmCommandSchema,
  learnedFirmDesignationResultSchema,
  linkBusinessNumberCommandSchema,
  numberLinkCommandResultSchema,
} from "./number-link.resource";

const haedeul = { supplierPartyId: "8001", supplierLabel: "해들푸드", businessNumber: "1234567890" };
const decision = {
  businessNumberLinkId: "3",
  businessNumber: "9000000016",
  workspaceId: "5",
  decidedAt: "2026-12-09T05:00:00Z",
  decidedByPrincipalId: "1",
  cause: "link",
  cancelledAt: null,
};

describe("운영자 학습 업체·연결 계정 공개 계약", () => {
  test("학습 업체 정하기는 계정과 업체의 숫자 id만 받는다 — 행위자는 세션에서 온다", () => {
    expect(designateLearnedFirmCommandSchema.parse({ workspaceId: "1", supplierPartyId: "8001" }))
      .toEqual({ workspaceId: "1", supplierPartyId: "8001" });
    expect(designateLearnedFirmCommandSchema.safeParse({ workspaceId: "1", supplierPartyId: "해들푸드" }).success).toBe(false);
    expect(designateLearnedFirmCommandSchema.safeParse({ workspaceId: "1", supplierPartyId: "8001", actorPrincipalId: "1" }).success)
      .toBe(false);
  });

  test("학습 업체 거절은 200 결과로 이유를 싣는다", () => {
    expect(learnedFirmDesignationResultSchema.parse({ kind: "rejected", rejection: { reason: "firm-held-elsewhere" } }).kind)
      .toBe("rejected");
    expect(learnedFirmDesignationResultSchema.safeParse({ kind: "rejected", rejection: { reason: "workspace-has-enabled-firm" } }).success)
      .toBe(false);
  });

  test("번호 연결은 옮길 계정의 숫자 id만 받는다 — 사업자번호도 행위자도 입력이 아니다", () => {
    expect(linkBusinessNumberCommandSchema.parse({ workspaceId: "5" })).toEqual({ workspaceId: "5" });
    expect(linkBusinessNumberCommandSchema.safeParse({}).success).toBe(false);
    expect(linkBusinessNumberCommandSchema.safeParse({ workspaceId: "5", businessNumber: "9000000016" }).success).toBe(false);
    expect(linkBusinessNumberCommandSchema.safeParse({ workspaceId: "5", actorPrincipalId: "1" }).success).toBe(false);
  });

  test("연결 결과는 계정마다 묶음의 앞뒤를 싣고, 번호를 등록하지 않은 계정도 싣는다", () => {
    const result = {
      kind: "linked",
      decision,
      situation: {
        businessNumber: "9000000016",
        currentDecision: decision,
        effects: [{
          workspace: { workspaceId: "1", name: "고객 1" },
          registeredBusinessId: "10",
          firm: haedeul,
          holdsBefore: true,
          holdsAfter: false,
        }, {
          workspace: { workspaceId: "5", name: "고객 5" },
          registeredBusinessId: null,
          firm: haedeul,
          holdsBefore: false,
          holdsAfter: true,
        }],
      },
    };
    expect(numberLinkCommandResultSchema.parse(result)).toEqual(result);
    expect(numberLinkCommandResultSchema.safeParse({ kind: "rejected", rejection: { reason: "past-deadline" } }).success).toBe(false);
  });

  test("다섯 operation은 사업자번호가 아니라 숫자 id 경로에서 파생하고 server가 소유한다", () => {
    expect(operatorNumberLinkV1Operations.designateLearnedFirm.buildPath({})).toBe("/api/v1/operator/learned-firm-designations");
    expect(operatorNumberLinkV1Operations.previewNumberLink.buildPath({ path: { registeredBusinessId: "10" }, query: { workspaceId: "5" } }))
      .toBe("/api/v1/operator/registered-businesses/10/number-link-preview?workspaceId=5");
    expect(operatorNumberLinkV1Operations.linkBusinessNumber.buildPath({ path: { registeredBusinessId: "10" } }))
      .toBe("/api/v1/operator/registered-businesses/10/number-linking");
    expect(operatorNumberLinkV1Operations.relinkBusinessNumber.buildPath({ path: { registeredBusinessId: "10" } }))
      .toBe("/api/v1/operator/registered-businesses/10/number-relinking");
    expect(operatorNumberLinkV1Operations.cancelNumberLink.buildPath({ path: { businessNumberLinkId: "3" } }))
      .toBe("/api/v1/operator/number-links/3/cancellation");
    for (const operationId of ["designateLearnedFirm", "previewNumberLink", "linkBusinessNumber", "relinkBusinessNumber", "cancelNumberLink"]) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operationId);
      expect(found).toHaveLength(1);
      expect(found[0]?.implementationOwner).toBe("server");
    }
  });
});
