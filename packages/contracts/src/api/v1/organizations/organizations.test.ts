import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { openAuctionListQuerySchema } from "../auctions/list-open-auctions.query";
import { organizationBiddersV1ResponseSchema } from "./bidders.response";
import { myOrganizationRecordV1ResponseSchema } from "./my-record.response";
import { myOrganizationV1Operations, organizationDetailV1Operations } from "./operations";
import { organizationProfileV1ResponseSchema } from "./profile.response";

const lineage = {
  buildId: "40",
  sourceReleaseId: "00000000-0000-4000-9000-000000000933",
  calcVersion: "org-round-summary-3",
  computedAt: "2026-12-15T03:00:00Z",
  coverage: null,
  regionScheme: null,
};
const emptyLineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
const window = { fromMonth: "2026-01", throughMonth: "2026-12" };

describe("학교 상세 계약(#933)", () => {
  test("머리·요약은 기관·지난 12달 공고의 참가제한지역·가운데 값과 근거 build 둘을 싣고 주소 칸은 없다", () => {
    const profile = {
      organization: { organizationId: "41", name: "남산초등학교", type: "school" },
      eligibilityAreas: [{
        area: { codeValueId: "7651", code: "15653", scheme: "eat:eligibility-area", label: "양산시" },
        auctionCount: 12,
      }],
      summary: {
        auctionCount: 12,
        participants: { median: 9, sampleCount: 11 },
        baseAmount: { median: { amount: "10000000.00", currency: "KRW" }, sampleCount: 12 },
      },
      meta: { asOf: "2026-12-15T03:00:00Z", window, roundSummaryBuild: lineage, eligibilityRoundBuild: emptyLineage },
    };
    expect(organizationProfileV1ResponseSchema.parse(profile)).toEqual(profile);
    expect(organizationProfileV1ResponseSchema.safeParse({ ...profile, address: "경남 양산시" }).success).toBe(false);
  });

  test("지난 12달 공고가 없는 학교는 요약이 0이고 가운데 값이 null이다", () => {
    const empty = {
      organization: { organizationId: "41", name: null, type: "school" },
      eligibilityAreas: [],
      summary: { auctionCount: 0, participants: { median: null, sampleCount: 0 }, baseAmount: { median: null, sampleCount: 0 } },
      meta: { asOf: "2026-12-15T03:00:00Z", window, roundSummaryBuild: emptyLineage, eligibilityRoundBuild: emptyLineage },
    };
    expect(organizationProfileV1ResponseSchema.parse(empty)).toEqual(empty);
  });

  test("자주 넣는 업체는 업체 id·실명·넣은 수·낙찰 수만 싣고 고객 여부·금액 칸은 받지 않는다", () => {
    const bidders = {
      bidders: [{ supplierPartyId: "7702", name: "도란축산", bidCount: 10, wonCount: 2 }],
      meta: { asOf: "2026-12-15T03:00:00Z", window, lineage, auctionCount: 12, bidderCount: 1 },
    };
    expect(organizationBiddersV1ResponseSchema.parse(bidders)).toEqual(bidders);
    for (const extra of [{ isCustomer: true }, { amount: { amount: "1.00", currency: "KRW" } }, { rank: 1 }]) {
      const row = { ...bidders.bidders[0], ...extra };
      expect(organizationBiddersV1ResponseSchema.safeParse({ ...bidders, bidders: [row] }).success).toBe(false);
    }
  });

  test("내 성적은 사업장마다 넣은 수·낙찰 수와 공고 단위 합계를 싣는다", () => {
    const record = {
      businesses: [
        { businessId: "101", linked: true, enteredCount: 3, wonCount: 1 },
        { businessId: "102", linked: false, enteredCount: 0, wonCount: 0 },
      ],
      totals: { enteredCount: 3, wonCount: 1 },
      meta: { asOf: "2026-12-15T03:00:00Z", calculationVersion: "auction-ledger-4", window, roundSummaryBuildId: "40" },
    };
    expect(myOrganizationRecordV1ResponseSchema.parse(record)).toEqual(record);
  });

  test("operation 넷이 공개 registry에 있고 공개 셋은 organizations, 내 성적은 me resource다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    for (const id of ["getOrganizationProfile", "listOrganizationBidders", "listOrganizationAwardPoints", "getMyOrganizationRecord"]) {
      expect(ids).toContain(id);
    }
    expect(organizationDetailV1Operations.listOrganizationBidders.route).toEqual({ resource: "organizations", segments: [{ kind: "parameter", name: "organizationId" }, "bidders"] });
    expect(myOrganizationV1Operations.getMyOrganizationRecord.route.resource).toBe("me");
  });

  test("지난 낙찰 점은 지역 점과 같은 조건 query를 받아 끈 조건도 기준 값을 함께 보낸다", () => {
    const query = organizationDetailV1Operations.listOrganizationAwardPoints.querySchema.parse({
      floorRate: "90.000", baseAmountNear: "10000000.00", off: "base-amount",
    });
    expect(query).toEqual({ period: "12m", floorRate: "90.000", baseAmountNear: "10000000.00", off: ["base-amount"] });
  });

  test("열린 공고 목록은 기관 필터를 숫자 id 하나로만 받는다", () => {
    expect(openAuctionListQuerySchema.parse({ organization: "41" }).organization).toBe("41");
    expect(openAuctionListQuerySchema.safeParse({ organization: "남산초" }).success).toBe(false);
    expect(openAuctionListQuerySchema.safeParse({ organization: ["41", "42"] }).success).toBe(false);
  });
});
