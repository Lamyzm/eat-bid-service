import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { firmBidsQuerySchema, firmBidsV1ResponseSchema } from "./bids.response";
import { firmV1Operations } from "./operations";
import { firmProfileV1ResponseSchema } from "./profile.response";
import { firmSearchQuerySchema, firmSearchV1ResponseSchema } from "./search-firms.response";

const lineage = {
  buildId: "51",
  sourceReleaseId: "00000000-0000-4000-9000-000000000936",
  calcVersion: "firm-round-entry-1",
  computedAt: "2026-12-15T12:40:00Z",
  coverage: null,
  regionScheme: null,
};
const emptyLineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
const window = { fromMonth: "2026-01", throughMonth: "2026-12" };
const pp = (value: string) => ({ value, unit: "percentage-points" as const });
const area = { codeValueId: "7651", code: "15653", scheme: "eat:eligibility-area", label: "양산시" };
const method = { codeValueId: "31", code: "01", scheme: "eat:award-method", label: "최저가" };
const scope = { period: "12m" as const, awardMethod: method, floorRate: pp("88.000"), widened: false };
const school = { organizationId: "41", name: "남산초등학교", type: "school" };

const profile = {
  state: "ready",
  firm: {
    supplierPartyId: "8004",
    name: "도란축산",
    previousNames: [{ name: "도란식품", lastSeenAt: "2025-03-02T01:00:00Z" }],
    mainArea: area,
    lastBidAt: "2026-12-14T02:00:00Z",
  },
  scope,
  bundles: [{ awardMethod: method, floorRate: pp("88.000"), auctionCount: 40 }, { awardMethod: null, floorRate: null, auctionCount: 2 }],
  summary: {
    auctionCount: 40,
    results: { awarded: 3, aboveFloor: 30, belowFloor: 5, notAwarded: 1, unknown: 1 },
    wonBidRate: { median: pp("88.1234"), sampleCount: 3 },
    participants: { median: 9, sampleCount: 40 },
  },
  months: [{ month: "2026-12", auctionCount: 4, wonCount: 1 }],
  items: { observedFromMonth: "2026-09", sampleCount: 12, rows: [{ item: null, auctionCount: 4 }] },
  topOrganizations: [{ organization: school, auctionCount: 6, wonCount: 1 }],
  topWinners: [{ supplierPartyId: "3334", name: "콜센", auctionCount: 7 }],
  meta: { asOf: "2026-12-15T13:00:00Z", window, lineage, mainAreaLineage: emptyLineage },
};

describe("업체 상세·업체 찾기 계약(#936)", () => {
  test("머리·요약은 실명·이전 이름·주로 낸 지역·범위·묶음 칩·결과 갈래·달·품목·상위 다섯을 근거 build와 함께 싣는다", () => {
    expect(firmProfileV1ResponseSchema.parse(profile)).toEqual(profile);
  });

  test("업체 응답은 고객 여부·사업자번호·순위 칸을 받지 않는다", () => {
    for (const extra of [{ isCustomer: true }, { businessNumber: "123-45-67890" }, { rank: 1 }]) {
      expect(firmProfileV1ResponseSchema.safeParse({ ...profile, firm: { ...profile.firm, ...extra } }).success).toBe(false);
      const winner = { ...profile.topWinners[0], ...extra };
      expect(firmProfileV1ResponseSchema.safeParse({ ...profile, topWinners: [winner] }).success).toBe(false);
    }
  });

  test("이용권이 없으면 머리도 없이 no-pass 하나다", () => {
    expect(firmProfileV1ResponseSchema.parse({ state: "no-pass" })).toEqual({ state: "no-pass" });
    expect(firmProfileV1ResponseSchema.safeParse({ state: "no-pass", firm: profile.firm }).success).toBe(false);
    expect(firmBidsV1ResponseSchema.parse({ state: "no-pass" })).toEqual({ state: "no-pass" });
    expect(firmSearchV1ResponseSchema.parse({ state: "no-pass" })).toEqual({ state: "no-pass" });
  });

  test("머리·요약 query는 축을 보내지 않으면 가장 많이 넣은 묶음을 기본으로 하고 이름 문자열 축은 받지 않는다", () => {
    const query = firmV1Operations.getFirmProfile.querySchema;
    expect(query.parse(undefined)).toEqual({ bundle: "most-entered" });
    expect(query.parse({ period: "24m", awardMethod: "31", floorRate: "88.000" }))
      .toEqual({ period: "24m", awardMethod: "31", floorRate: "88.000", bundle: "most-entered" });
    expect(query.safeParse({ awardMethod: "최저가" }).success).toBe(false);
    expect(query.safeParse({ period: "36m" }).success).toBe(false);
  });

  test("include=top-details만 받고 그때 학교 마지막 날과 가져간 업체 낙찰 값 가운데를 싣는다(#1118)", () => {
    const query = firmV1Operations.getFirmProfile.querySchema;
    expect(query.parse({ include: "top-details" })).toEqual({ bundle: "most-entered", include: ["top-details"] });
    expect(query.safeParse({ include: "everything" }).success).toBe(false);
    const detailed = {
      ...profile,
      topOrganizations: [{ ...profile.topOrganizations[0], lastOpenedAt: "2026-12-11T02:00:00Z" }],
      topWinners: [{
        ...profile.topWinners[0],
        awardedBidRate: { median: pp("87.3000"), sampleCount: 7, latest: [pp("87.1000"), pp("87.9000"), pp("86.5000")] },
      }],
    };
    expect(firmProfileV1ResponseSchema.parse(detailed)).toEqual(detailed);
    const four = { ...detailed.topWinners[0], awardedBidRate: { median: null, sampleCount: 0, latest: [pp("87.1000"), pp("87.2000"), pp("87.3000"), pp("87.4000")] } };
    expect(firmProfileV1ResponseSchema.safeParse({ ...profile, topWinners: [four] }).success).toBe(false);
  });

  test("include=collected로 부를 때만 숫자가 담은 결과 수집의 범위를 싣고 그 칸이 없는 응답도 그대로 읽는다(#1359)", () => {
    const query = firmV1Operations.getFirmProfile.querySchema;
    expect(query.parse({ include: ["top-details", "collected"] })).toEqual({ bundle: "most-entered", include: ["top-details", "collected"] });
    expect(firmBidsQuerySchema.parse({ include: "collected" }).include).toEqual(["collected"]);
    expect(firmSearchQuerySchema.parse({ q: "축산", include: ["main-area", "collected"] }).include).toEqual(["main-area", "collected"]);
    const collected = { resultsThrough: "2026-12-15T12:10:00Z", publicationsAfterBuild: 3 };
    const answered = { ...profile, meta: { ...profile.meta, collected } };
    expect(firmProfileV1ResponseSchema.parse(answered)).toEqual(answered);
    expect(firmProfileV1ResponseSchema.parse(profile)).toEqual(profile);
  });

  test("넣은 공고 query는 기본 12달·전체·20줄이고 한 쪽은 1,000줄까지다", () => {
    expect(firmBidsQuerySchema.parse({})).toEqual({ period: "12m", result: "all", limit: 20 });
    expect(firmBidsQuerySchema.parse({ cursor: "9001", build: "51", limit: "100", result: "awarded", organization: "41" }))
      .toEqual({ period: "12m", result: "awarded", limit: 100, cursor: "9001", build: "51", organization: "41" });
    expect(firmBidsQuerySchema.safeParse({ limit: "1001" }).success).toBe(false);
    expect(firmBidsQuerySchema.safeParse({ organization: "남산초" }).success).toBe(false);
  });

  test("넣은 공고 한 줄은 기초금액 대비 값 셋·결과 갈래·실명 낙찰 업체를 싣고 다음 커서를 낸다", () => {
    const bids = {
      state: "ready",
      scope,
      rows: [{
        auctionId: "9001",
        openedAt: "2026-12-14T02:00:00Z",
        organization: school,
        awardMethod: method,
        floorRate: pp("88.000"),
        item: null,
        rosterSize: 12,
        submissionCount: 1,
        bidRate: pp("88.0350"),
        dayFloorBidRate: pp("88.0100"),
        awardedBidRate: pp("88.0120"),
        result: "above-floor",
        winner: { supplierPartyId: "3334", name: "콜센" },
      }],
      totalCount: 40,
      nextCursor: "9001",
      meta: { asOf: "2026-12-15T13:00:00Z", window, lineage },
    };
    expect(firmBidsV1ResponseSchema.parse(bids)).toEqual(bids);
    const unknownResult = { ...bids, rows: [{ ...bids.rows[0], result: "lost" }] };
    expect(firmBidsV1ResponseSchema.safeParse(unknownResult).success).toBe(false);
  });

  test("업체 찾기는 두 글자 아래를 받지 않고 이름 같은 업체 수·전체 수·오늘 횟수를 싣는다", () => {
    expect(firmSearchQuerySchema.safeParse({ q: "축" }).success).toBe(false);
    expect(firmSearchQuerySchema.parse({ q: " 축산 " })).toEqual({ q: "축산" });
    const search = {
      state: "ready",
      rows: [{
        supplierPartyId: "8004",
        name: "도란축산",
        sameName: true,
        lastBidAt: "2026-12-14T02:00:00Z",
        recent: { auctionCount: 40, wonCount: 3, topOrganization: school },
      }],
      sameNameCount: 1,
      totalCount: 1,
      nextCursor: null,
      quota: { day: "2026-12-15", used: 3, limit: 100 },
      meta: { asOf: "2026-12-15T13:00:00Z", lineage },
    };
    expect(firmSearchV1ResponseSchema.parse(search)).toEqual(search);
    const withNumber = { ...search, rows: [{ ...search.rows[0], businessNumber: "123-45-67890" }] };
    expect(firmSearchV1ResponseSchema.safeParse(withNumber).success).toBe(false);
  });

  test("업체 찾기는 include=main-area로 부를 때만 줄마다 주로 낸 지역과 그 근거를 받고 그 칸이 없는 옛 응답도 그대로 읽는다", () => {
    expect(firmSearchQuerySchema.parse({ q: "축산", include: "main-area" })).toEqual({ q: "축산", include: ["main-area"] });
    expect(firmSearchQuerySchema.safeParse({ q: "축산", include: "winner" }).success).toBe(false);
    const area = { codeValueId: "7651", code: "15653", scheme: "eat:eligibility-area", label: "경남/양산시" };
    const row = {
      supplierPartyId: "8004",
      name: "도란축산",
      sameName: true,
      lastBidAt: "2026-12-14T02:00:00Z",
      recent: { auctionCount: 40, wonCount: 3, topOrganization: school },
    };
    const search = {
      state: "ready",
      rows: [{ ...row, mainArea: area }, { ...row, supplierPartyId: "3451", sameName: false, mainArea: null }],
      sameNameCount: 1,
      totalCount: 2,
      nextCursor: null,
      quota: { day: "2026-12-15", used: 3, limit: 100 },
      meta: { asOf: "2026-12-15T13:00:00Z", lineage, mainAreaLineage: lineage },
    };
    expect(firmSearchV1ResponseSchema.parse(search)).toEqual(search);
    const old = { ...search, rows: [row], meta: { asOf: "2026-12-15T13:00:00Z", lineage } };
    expect(firmSearchV1ResponseSchema.parse(old)).toEqual(old);
  });

  test("operation 셋이 공개 registry의 firms resource에 있고 검색은 429를, 넣은 공고는 409를 말한다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    for (const id of ["searchFirms", "getFirmProfile", "listFirmBids"]) expect(ids).toContain(id);
    expect(firmV1Operations.listFirmBids.route).toEqual({ resource: "firms", segments: [{ kind: "parameter", name: "supplierPartyId" }, "bids"] });
    expect(Object.keys(firmV1Operations.searchFirms.problemResponses)).toContain("429");
    expect(Object.keys(firmV1Operations.listFirmBids.problemResponses)).toContain("409");
  });
});
