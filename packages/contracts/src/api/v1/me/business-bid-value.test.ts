import { describe, expect, test } from "bun:test";

import { readEatBidNumber } from "../../../atoms/eat-bid-number";
import { publicHttpOperationRegistry } from "../../registry";
import { businessBidValueQuerySchema, myBusinessBidValueV1Operations } from "./business-bid-value.operations";
import { businessBidValueV1ResponseSchema } from "./business-bid-value.response";

const auction = {
  auctionId: "2797346",
  displayBidNo: "E261204-702470-0",
  organizationLabel: "김해수남고등학교",
  floorRate: { value: "90.000", unit: "percentage-points" },
  closesAt: "2026-12-09T01:00:00Z",
};

const position = {
  amount: { amount: "3532994.00", currency: "KRW" },
  baseRelativeRate: { value: "89.2170", unit: "percentage-points" },
};

describe("사업장 공고 값 operation 계약", () => {
  test("경로는 등록 사업장 숫자 id 아래에 있고 공고번호는 query로만 받는다", () => {
    const operation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
    expect(operation.openApiPath).toBe("/api/v1/me/businesses/{businessId}/bid-value");
    expect(operation.buildPath({ path: { businessId: "41" }, query: { bidNo: "E261204-702470-0" } }))
      .toBe("/api/v1/me/businesses/41/bid-value?bidNo=E261204-702470-0");
    expect(publicHttpOperationRegistry).toContain(operation);
  });

  test("공고번호는 eaT 공고번호-차수 꼴만 받는다", () => {
    expect(businessBidValueQuerySchema.safeParse({ bidNo: "E261204-702470-0" }).success).toBe(true);
    expect(businessBidValueQuerySchema.safeParse({ bidNo: "E261204-702470" }).success).toBe(false);
    expect(businessBidValueQuerySchema.safeParse({ bidNo: "2797346" }).success).toBe(false);
    expect(businessBidValueQuerySchema.safeParse({ bidNo: "E261204-702470-0", businessNumber: "1248100998" }).success).toBe(false);
  });

  test("include는 홑값(옛 확장)과 목록을 모두 받고 모르는 값은 거절한다(#982)", () => {
    expect(businessBidValueQuerySchema.parse({ bidNo: "E261204-702470-0", include: "business-value" }).include).toEqual(["business-value"]);
    expect(businessBidValueQuerySchema.parse({ bidNo: "E261204-702470-0", include: ["business-value", "auction-context"] }).include)
      .toEqual(["business-value", "auction-context"]);
    expect(businessBidValueQuerySchema.safeParse({ bidNo: "E261204-702470-0", include: "closed" }).success).toBe(false);
    expect(myBusinessBidValueV1Operations.getMyBusinessBidValue.buildPath({
      path: { businessId: "41" },
      query: { bidNo: "E261204-702470-0", include: ["business-value", "auction-context"] },
    })).toBe("/api/v1/me/businesses/41/bid-value?bidNo=E261204-702470-0&include=business-value&include=auction-context");
  });

  test("공고명은 요청할 때만 오는 공고 머리 칸이고 없을 수 있다", () => {
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "valued", auction: { ...auction, title: "2027년 1월 육류 구매" }, value: { state: "not-computed" } }).success).toBe(true);
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "valued", auction: { ...auction, title: null }, value: { state: "not-computed" } }).success).toBe(true);
  });

  test("화면 글자는 앞뒤 공백만 걷고 꼴이 다르면 고쳐 맞추지 않는다", () => {
    expect(readEatBidNumber("  E261204-702470-0\n")).toBe("E261204-702470-0");
    expect(readEatBidNumber("E261204 702470 0")).toBeNull();
    expect(readEatBidNumber("공고번호-차수")).toBeNull();
  });

  test("세 상태를 이름으로 가르고 값은 학습 맞춤 한 장과 같은 꼴이다", () => {
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "auction-not-found" }).success).toBe(true);
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "business-not-enabled", auction }).success).toBe(true);
    expect(businessBidValueV1ResponseSchema.safeParse({
      state: "evaluated", auction, value: { state: "learned", version: "0123456789ab", position },
    }).success).toBe(true);
    expect(businessBidValueV1ResponseSchema.safeParse({
      state: "evaluated", auction, value: { state: "fallback", fallbackReason: "no-value", position },
    }).success).toBe(true);
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "evaluated", auction, value: null }).success).toBe(true);
    // 공고를 못 찾았는데 머리를 싣거나, 값 칸 없이 따져 봤다고 말하면 계약 위반이다.
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "auction-not-found", auction }).success).toBe(false);
    expect(businessBidValueV1ResponseSchema.safeParse({ state: "evaluated", auction }).success).toBe(false);
  });
});
