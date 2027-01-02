import { describe, expect, test } from "bun:test";

import { firmRecordLinkCharacters, firmRecordTokenLength, firmRecordTokenTextSchema } from "../../../atoms/firm-record-token";
import { publicHttpOperationRegistry } from "../../registry";
import { issueOperatorFirmRecordLinkOutcomeSchema, operatorFirmRecordLinkStateSchema } from "../operator/firm-record-link.resource";
import { operatorFirmRecordLinkV1Operations } from "../operator/firm-record-link.operations";
import { firmRecordV1Operations } from "./operations";
import { firmRecordSchema, type FirmRecordV1Response } from "./resource";

const token = "a".repeat(firmRecordTokenLength);
const won = (amount: string) => ({ amount, currency: "KRW" as const });

const recorded = {
  firm: { name: "예시푸드", maskedBusinessNumber: "900-00-***16" },
  contactPhoneNumber: "010-0000-0000",
  record: {
    status: "recorded",
    period: { fromKst: "2026-01-01", throughKst: "2026-12-31" },
    totals: { bidCount: 24, awardedCount: 2, belowFloorCount: 10, averageAwardCount: "0.4", nextRankCount: 1, awardedAmount: won("5000000.00") },
    months: Array.from({ length: 12 }, (_, at) => ({
      month: `2026-${String(at + 1).padStart(2, "0")}`,
      bidCount: 2,
      awardedCount: at < 2 ? 1 : 0,
      belowFloorCount: 1,
      averageAwardCount: "0.0",
    })),
    nextRanks: [{
      openedOn: "2026-03-10",
      organizationLabel: "예시중학교",
      title: "3월 급식 식재료",
      rosterSize: 60,
      ownAmount: won("2700100.00"),
      awardedAmount: won("2700000.00"),
      gapAmount: won("100.00"),
      ownRate: { value: "90.0033", unit: "percentage-points" },
      awardedRate: { value: "90.0000", unit: "percentage-points" },
      gapRate: { value: "0.0033", unit: "percentage-points" },
    }],
    comparison: {
      status: "compared",
      total: { comparedBidCount: 12, actualAwardCount: 1, eatbidAwardCount: 2 },
      months: [{ month: "2026-05", comparedBidCount: 12, actualAwardCount: 1, eatbidAwardCount: 2 }],
    },
  },
} satisfies FirmRecordV1Response;

describe("투찰 기록 공개 계약", () => {
  test("링크 값은 소문자와 숫자 26자이고 헷갈리는 글자와 붙임표를 받지 않는다", () => {
    expect(new Set(firmRecordLinkCharacters).size).toBe(32);
    expect(token).toHaveLength(firmRecordTokenLength);
    expect(firmRecordTokenTextSchema.safeParse(token).success).toBe(true);
    for (const letter of firmRecordLinkCharacters) expect(firmRecordTokenTextSchema.safeParse(letter.repeat(26)).success).toBe(true);
    for (const wrong of ["", token.slice(1), `${token}a`, ...["l", "o", "0", "1", "-", "_", "A", "%"].map((letter) => `${token.slice(1)}${letter}`)]) {
      expect(firmRecordTokenTextSchema.safeParse(wrong).success).toBe(false);
    }
  });

  test("기록은 로그인 없이 링크 값만으로 묻고 401과 403을 선언하지 않는다", () => {
    const operation = firmRecordV1Operations.getFirmRecord;
    expect(publicHttpOperationRegistry).toContain(operation);
    expect(operation.buildPath({ path: { token } })).toBe(`/api/v1/firm-records/${token}`);
    expect(operation.problemStatuses).toEqual([400, 404, 500, 503]);
  });

  test("받는 사람에게 내지 않는 key가 섞이면 응답 검증에서 떨어진다", () => {
    expect(firmRecordSchema.parse(recorded)).toEqual(recorded);
    for (const extra of [{ supplierPartyId: "1" }, { memo: "운영자 글" }, { customer: true }, { modelVersion: "example" }]) {
      expect(firmRecordSchema.safeParse({ ...recorded, ...extra }).success).toBe(false);
      expect(firmRecordSchema.safeParse({ ...recorded, firm: { ...recorded.firm, ...extra } }).success).toBe(false);
      expect(firmRecordSchema.safeParse({ ...recorded, record: { ...recorded.record, ...extra } }).success).toBe(false);
    }
  });

  test("사업자번호는 가린 꼴만 싣는다", () => {
    for (const maskedBusinessNumber of ["900-00-00016", "9000000016"]) {
      expect(firmRecordSchema.safeParse({ ...recorded, firm: { ...recorded.firm, maskedBusinessNumber } }).success).toBe(false);
    }
  });
});

describe("투찰 기록 링크 운영자 계약", () => {
  test("읽기, 만들기, 끄기가 한 주소를 쓰고 모두 운영자 권한을 묻는다", () => {
    for (const operation of Object.values(operatorFirmRecordLinkV1Operations)) {
      expect(operation.buildPath({ path: { supplierPartyId: "42" } })).toBe("/api/v1/operator/firms/42/record-link");
      expect(operation.problemStatuses).toContain(403);
    }
  });

  test("보낼 기록이 없어 만들지 않은 것과 만든 것을 가른다", () => {
    const link = { token, opensThroughKst: "2027-04-02" };
    expect(issueOperatorFirmRecordLinkOutcomeSchema.safeParse({ kind: "issued", link }).success).toBe(true);
    expect(issueOperatorFirmRecordLinkOutcomeSchema.safeParse({ kind: "no-record" }).success).toBe(true);
    expect(issueOperatorFirmRecordLinkOutcomeSchema.safeParse({ kind: "no-record", link }).success).toBe(false);
    expect(operatorFirmRecordLinkStateSchema.safeParse({ supplierPartyId: "42", hasRecord: false, link: null }).success).toBe(true);
  });
});
