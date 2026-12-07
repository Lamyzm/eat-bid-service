import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import {
  recordBusinessEatObservationCommandSchema,
  recordBusinessEatObservationV1ResponseSchema,
} from "./business-eat-observation.command";
import { myBusinessEatObservationV1Operations } from "./business-eat-observation.operations";

const submitted = { amount: "3532994.00", currency: "KRW" } as const;

describe("사업장 eaT 관측 operation 계약", () => {
  test("등록 사업장 숫자 id 아래의 POST이고 공개 registry에 있다", () => {
    const operation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;
    expect(operation.method).toBe("post");
    expect(operation.openApiPath).toBe("/api/v1/me/businesses/{businessId}/eat-observations");
    expect(operation.buildPath({ path: { businessId: "41" }, query: undefined })).toBe("/api/v1/me/businesses/41/eat-observations");
    expect(publicHttpOperationRegistry).toContain(operation);
  });

  test("판정과 넣은 금액을 받고 안 넣었으면 금액이 null이다", () => {
    const parse = (value: unknown) => recordBusinessEatObservationCommandSchema.safeParse(value).success;
    expect(parse({ bidNo: "E261202-706533-0", ability: { able: true }, submittedAmount: null })).toBe(true);
    expect(parse({ bidNo: "E261202-706533-0", ability: { able: true }, submittedAmount: submitted })).toBe(true);
    expect(parse({
      bidNo: "E261204-706627-0",
      ability: { able: false, reason: "입찰 참여 대상이 아닙니다." },
      submittedAmount: null,
    })).toBe(true);
    expect(parse({ bidNo: "E261204-706627-0", ability: { able: false, reason: null }, submittedAmount: null })).toBe(true);
  });

  test("사업자번호·원문·꼴이 어긋난 값은 받지 않는다", () => {
    const parse = (value: unknown) => recordBusinessEatObservationCommandSchema.safeParse(value).success;
    const base = { bidNo: "E261202-706533-0", ability: { able: true }, submittedAmount: null };
    expect(parse({ ...base, businessNumber: "1248100998" })).toBe(false);
    expect(parse({ ...base, raw: "<Dataset/>" })).toBe(false);
    expect(parse({ ...base, bidNo: "E261202-706533" })).toBe(false);
    // 넣을 수 있다는 판정에 사유를 붙이거나, 빈 사유를 글자로 보내면 계약 위반이다.
    expect(parse({ ...base, ability: { able: true, reason: "x" } })).toBe(false);
    expect(parse({ ...base, ability: { able: false, reason: "  " } })).toBe(false);
    // 금액은 통화와 소수 둘째 자리를 갖춘 정확한 KRW다. 숫자나 쉼표 글자는 받지 않는다.
    expect(parse({ ...base, submittedAmount: 3532994 })).toBe(false);
    expect(parse({ ...base, submittedAmount: { amount: "3,532,994", currency: "KRW" } })).toBe(false);
  });

  test("응답은 남김과 공고 못 찾음 둘이다", () => {
    expect(recordBusinessEatObservationV1ResponseSchema.safeParse({ state: "recorded" }).success).toBe(true);
    expect(recordBusinessEatObservationV1ResponseSchema.safeParse({ state: "auction-not-found" }).success).toBe(true);
    expect(recordBusinessEatObservationV1ResponseSchema.safeParse({ state: "ignored" }).success).toBe(false);
  });
});
