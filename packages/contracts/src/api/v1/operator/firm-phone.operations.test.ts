import { describe, expect, test } from "bun:test";
import { z } from "zod";

import { phoneNumberInputSchema } from "../../../atoms/phone-number";
import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorFirmPhoneV1Operations } from "./firm-phone.operations";
import {
  operatorFirmPhoneEntrySeenQuerySchema,
  operatorFirmPhoneFetchedSources,
  operatorFirmPhonesSchema,
  operatorFirmPhoneSourceKindSchema,
  saveOperatorFirmPhoneCommandSchema,
} from "./firm-phone.resource";

const updatedAt = "2027-01-02T01:00:00Z";
const saved = { state: "saved", source: { kind: "bizno" }, phoneNumber: "055-900-0000", confirmedOn: "2027-01-02", chosen: true, updatedAt } as const;
const cleared = { state: "cleared", source: { kind: "procurement-registry" }, reason: "refused", updatedAt } as const;

describe("업체 전화번호 공개 계약", () => {
  test("운영자가 적을 수 있는 출처에는 서버가 넣는 출처가 없고, 직접 적은 곳만 글을 받는다", () => {
    const parse = (source: unknown) => saveOperatorFirmPhoneCommandSchema.safeParse({ phoneNumber: "055-900-0000", source }).success;
    const fetched: readonly string[] = operatorFirmPhoneFetchedSources;
    for (const kind of operatorFirmPhoneSourceKindSchema.options.filter((kind) => !fetched.includes(kind) && kind !== "other")) {
      expect(parse({ kind })).toBe(true);
      expect(parse({ kind, text: "예시" })).toBe(false);
    }
    for (const kind of operatorFirmPhoneFetchedSources) expect(parse({ kind })).toBe(false);
    expect(parse({ kind: "other", text: "예시 협회 명부" })).toBe(true);
    expect(parse({ kind: "other" })).toBe(false);
  });

  test("뒷자리를 가린 번호는 어떻게 붙여넣어도 저장할 번호가 되지 않는다", () => {
    for (const masked of ["055-900-****", "055-900-***", "055-***-0000", "055 900 ****", "055900****", "055-900-00**"]) {
      expect(phoneNumberInputSchema.safeParse(masked).success).toBe(false);
      expect(saveOperatorFirmPhoneCommandSchema.safeParse({ phoneNumber: masked, source: { kind: "bizno" } }).success).toBe(false);
    }
  });

  test("전화번호가 있는 업체 목록은 업체 번호만 싣고, 업체 한 곳의 경로와 겹치지 않는다", () => {
    const operation = operatorFirmPhoneV1Operations.listOperatorFirmPhoneHolders;
    expect(operation.openApiPath).toBe("/api/v1/operator/firm-phone-holders");
    const schema = operation.successResponses[200].schema;
    expect(schema.safeParse({ supplierPartyIds: ["42"] }).success).toBe(true);
    expect(schema.safeParse({ supplierPartyIds: ["42"], phoneNumber: "055-900-0000" }).success).toBe(false);
    expect(operationBudgets.listOperatorFirmPhoneHolders).toEqual(operationBudgets.getOperatorFirmPhones);
  });

  test("지운 칸에는 번호가 실리지 않고, 번호가 있는 칸에는 지운 까닭이 실리지 않는다", () => {
    const parse = (...phones: unknown[]) => operatorFirmPhonesSchema.safeParse({ supplierPartyId: "42", phones }).success;
    expect(parse()).toBe(true);
    expect(parse(cleared, saved)).toBe(true);
    expect(parse({ ...cleared, phoneNumber: "055-900-0000" })).toBe(false);
    expect(parse({ ...saved, reason: "refused" })).toBe(false);
  });

  test("쓰기는 화면이 본 칸을 반드시 밝히고, 칸이 없던 화면은 none을 보낸다", () => {
    const parse = (query: unknown) => operatorFirmPhoneEntrySeenQuerySchema.safeParse(query).success;
    expect(parse({ seen: updatedAt })).toBe(true);
    expect(parse({ seen: "none" })).toBe(true);
    expect(parse({})).toBe(false);
  });

  test("운영자 경로가 아닌 응답에는 업체 전화번호가 실리지 않는다", () => {
    const customerFacing = publicHttpOperationRegistry.filter((operation) => !operation.openApiPath.startsWith("/api/v1/operator"));
    expect(customerFacing.length).toBeGreaterThan(0);
    for (const operation of customerFacing) {
      for (const { schema } of Object.values(operation.successResponses as Record<string, { readonly schema: z.ZodType }>)) {
        expect(JSON.stringify(z.toJSONSchema(schema, { unrepresentable: "any" }))).not.toContain("OperatorFirmPhone");
      }
    }
  });

  test("번호는 주소에 싣지 않고, 다섯 operation이 모두 등록돼 있다", () => {
    const paths = Object.values(operatorFirmPhoneV1Operations).map((operation) => [operation.method, operation.openApiPath]);
    expect(paths).toEqual([
      ["get", "/api/v1/operator/firm-phone-holders"],
      ["get", "/api/v1/operator/firms/{supplierPartyId}/phones"],
      ["put", "/api/v1/operator/firms/{supplierPartyId}/phones"],
      ["delete", "/api/v1/operator/firms/{supplierPartyId}/phones/{source}"],
      ["put", "/api/v1/operator/firms/{supplierPartyId}/chosen-phone"],
    ]);
    const registered = publicHttpOperationRegistry.map((operation) => operation.operationId as string);
    for (const { operationId } of Object.values(operatorFirmPhoneV1Operations)) {
      expect(registered).toContain(operationId);
      expect(operationBudgets[operationId]).toBeDefined();
    }
  });
});
