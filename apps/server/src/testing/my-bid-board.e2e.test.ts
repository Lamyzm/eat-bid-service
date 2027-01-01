// docker 없이 Nest ingress만 세우고 세션 guard·둘러보기 운영자 인가·공고 배정·계약 경로·응답 schema를 실제 HTTP로 확인한다.
// 저장소는 주입한 port다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myBidBoardV1Operations, myBidBoardV1ResponseSchema, sessionV1Operations } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { RegionPreferenceRecord, RegionPreferenceRepository } from "../modules/account/application/region-preference-repository";
import type { OpenAuctionReader, OpenAuctionRecord } from "../modules/procurement/application/open-auction-reader";
import type { OperatorFirmMarketRecord, OperatorFirmReader } from "../modules/procurement/application/operator-firm-reader";
import type { BusinessAreaReader } from "../modules/procurement/application/business-area-reader";
import type { LearnedPickReader } from "../modules/procurement/application/learned-pick-reader";
import type { ValueCheckScoreReader } from "../modules/procurement/application/value-check-score-reader";
import type { LearnedPickDesignationStore } from "../modules/procurement/application/learned-pick-designation-store";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";
import { accountPassReaderFor, noticeSeatReaderFor } from "../../fixtures/amount-access.fixture";
import type { AccountPassReader } from "../modules/entitlement/application/account-pass-store";
import type { NoticeSeatReader } from "../modules/entitlement/shared/notice-seats/application/notice-seat-reader";
import { learnedReaderOf } from "../../fixtures/per-firm-readers";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

const row: OpenAuctionRecord = {
  auctionAttemptId: 2_797_346n,
  organization: { organizationId: 1n, label: "주촌초등학교", type: "school" },
  itemLabel: "육류 , 가금류",
  title: "(주촌초등학교) 2026년 11월 식재료(육류) 구입 소액수의 공고",
  displayBidNo: "G2026-1013",
  soloBidMethod: null,
  changeKind: null,
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  region: null,
  eligibilityAreas: null,
  termsRevisionId: 9n,
  closesAt: Temporal.Instant.from("2026-10-13T01:00:00Z"),
  baseAmount: krw(canonicalDecimal("8756540.00", 2)),
  bidCount: 52,
  observedAt: Temporal.Instant.from("2026-10-12T00:40:00Z"),
  sourceLastChangedAt: null,
  orgSummary: null,
};

const openAuctionReader: OpenAuctionReader = {
  listOpen: async () => ({
    kind: "page",
    page: {
      auctions: [row], nextCursor: null, sampleCount: 1, eligibilityMatchedCount: 1, eligibilityUnobservedCount: 0,
      snapshotLineage: null, orgSummaryLineage: null,
    },
  }),
};

const regions = (preference: RegionPreferenceRecord) =>
  ({ readPreference: async () => preference }) as unknown as RegionPreferenceRepository;

const kimhae: RegionPreferenceRecord = {
  areas: [{ codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
  confirmedAt: Temporal.Instant.from("2026-10-01T00:00:00Z"),
};

const path = myBidBoardV1Operations.getMyBidBoard.buildPath({ path: undefined });

async function withServer(
  options: {
    readonly grants: OperatorGrantReader;
    readonly preference?: RegionPreferenceRecord;
    readonly reader?: OpenAuctionReader;
    readonly firms?: OperatorFirmReader;
    readonly regionPreferenceRepository?: RegionPreferenceRepository;
    readonly learnedPickReader?: LearnedPickReader;
    /** 이번 달 선정이 읽는 성적이다. 주지 않으면 DB 없는 시험이라 읽기가 실패한다. */
    readonly valueCheckScoreReader?: ValueCheckScoreReader;
    readonly learnedPickDesignationStore?: LearnedPickDesignationStore;
    /** 계정 이용권이다. 주지 않으면 요청 계정(7)이 지금 이용권을 가졌다. */
    readonly accountPassReader?: AccountPassReader;
    /** 계정 자리다. 주지 않으면 공고가 열리는 지역의 자리에 들었다. */
    readonly noticeSeatReader?: NoticeSeatReader;
    readonly businessAreaReader?: BusinessAreaReader;
  },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    clock: fixedClock(Temporal.Instant.from("2026-10-12T00:47:00Z")),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    openAuctionReader: options.reader ?? openAuctionReader,
    regionPreferenceRepository: options.regionPreferenceRepository ?? regions(options.preference ?? kimhae),
    operatorFirmReader: options.firms,
    learnedPickReader: options.learnedPickReader === undefined ? undefined : learnedReaderOf(options.learnedPickReader),
    valueCheckScoreReader: options.valueCheckScoreReader,
    learnedPickDesignationStore: options.learnedPickDesignationStore,
    accountPassReader: options.accountPassReader ?? accountPassReaderFor([7n]),
    noticeSeatReader: options.noticeSeatReader ?? noticeSeatReaderFor(),
    businessAreaReader: options.businessAreaReader,
    accountRepository,
    operatorGrantReader: options.grants,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

/** 성적이 아직 없는 업체다. 선정은 기록이 적어 전국 1등(K2)이다. */
const noScore: ValueCheckScoreReader = {
  readActive: async () => null,
  readActiveForFirm: async () => null,
  readActiveForFirms: async (ids) => new Map(ids.map((id) => [id, null] as const)),
};

const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const notOperator: OperatorGrantReader = { hasActiveGrant: async () => false };

describe("오늘 투찰 HTTP 경계", () => {
  test("운영자가 아니어도 이용권이 있는 계정이면 관심 지역 공고마다 전국 공식을 내고, DB 없는 맞춤 칸은 계산하지 못했다고 말한다", async () => {
    await withServer({ grants: notOperator }, async (server) => {
      const response = await request(server).get(`${path}?items=육류&items=가금류`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(response.body.regionPreference).toBe("confirmed");
      // 마감 창은 오늘부터 30일이다(EAT-350) — 열린 공고 전부를 싣는다.
      expect(response.body.closesBeforeDate).toBe("2026-11-11");
      expect(response.body.rows).toHaveLength(1);
      expect(response.body.rows[0].auctionId).toBe("2797346");
      expect(response.body.rows[0].rule.state).toBe("applicable");
      // 이 시험은 DB 없이 돈다. 맞춤 시장 조회가 실패해도 전국 공식은 살아 있다.
      expect(response.body.rows[0].market).toEqual({ state: "not-applicable", reasons: ["market-data-unavailable"] });
      expect(response.body.marketPick).toMatchObject({ state: "not-applicable", reasons: ["market-data-unavailable"], windowMonths: 3 });
    });
  });

  test("include=value-models는 받는 값이고, 사업장 값 칸과 같은 업체 결정을 써서 그 결정을 못 읽으면 같은 응답을 낸다", async () => {
    await withServer({ grants: notOperator }, async (server) => {
      // 이 시험은 DB 없이 돈다. 업체 결정은 등록 목록을 읽지 못하면 던지므로(값을 받던 업체가 조용히 값을 잃지 않게) 둘 다 같은 503이다.
      const models = await request(server).get(`${path}?items=육류&include=value-models`);
      const values = await request(server).get(`${path}?items=육류&include=business-values`);
      expect(models.status).not.toBe(400);
      expect(models.status).toBe(values.status);
      const plain = await request(server).get(`${path}?items=육류`);
      expect(plain.status).toBe(200);
      expect(plain.body.rows[0]).not.toHaveProperty("valueModels");
    });
  });

  test("관심 지역을 확인하지 않았으면 행 없이 unconfirmed다", async () => {
    await withServer({ grants: granted, preference: { areas: [], confirmedAt: null } }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ regionPreference: "unconfirmed", asOf: "2026-10-12T00:47:00Z", rows: [] });
    });
  });

  test("areaBasis=business면 관심 지역을 정하지 않았어도 사업장의 지난 투찰 지역으로 공고를 싣고, 사업장 지역은 그때만 싣는다", async () => {
    const asked: (readonly bigint[] | null)[] = [];
    const reader: OpenAuctionReader = {
      listOpen: async (query) => {
        asked.push(query.eligibilityAreaCodeValueIds);
        return openAuctionReader.listOpen(query);
      },
    };
    const businessAreaReader: BusinessAreaReader = {
      read: async () => [{ registeredBusinessId: 31n, source: "past-bids", areas: kimhae.areas }],
    };
    await withServer(
      { grants: notOperator, reader, businessAreaReader, preference: { areas: [], confirmedAt: null } },
      async (server) => {
        const response = await request(server).get(`${path}?areaBasis=business`);
        expect(response.status).toBe(200);
        expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
        expect(response.body.regionPreference).toBe("confirmed");
        expect(response.body.rows).toHaveLength(1);
        expect(response.body.businessAreas).toEqual([{
          registeredBusinessId: "31",
          source: "past-bids",
          eligibilityAreas: [{ codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
        }]);
        expect(asked).toEqual([[15653n]]);
        // query를 보내지 않은 옛 web에는 옛 응답 그대로다.
        const old = await request(server).get(path);
        expect(old.body).toEqual({ regionPreference: "unconfirmed", asOf: "2026-10-12T00:47:00Z", rows: [] });
        expect((await request(server).get(`${path}?areaBasis=preference`)).status).toBe(400);
      },
    );
  });

  test("이용권이 없는 계정은 운영자여도 공고만 받고 금액 칸이 비며, 까닭은 include=amount-access일 때만 싣는다", async () => {
    await withServer({ grants: granted, accountPassReader: accountPassReaderFor([]) }, async (server) => {
      const plain = await request(server).get(path);
      expect(plain.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(plain.body).success).toBe(true);
      expect(plain.body.rows).toHaveLength(1);
      expect([plain.body.rows[0].rule, plain.body.rows[0].market]).toEqual([null, null]);
      expect("amountAccess" in plain.body.rows[0]).toBe(false);
      const opted = await request(server).get(`${path}?include=amount-access`);
      expect(opted.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(opted.body).success).toBe(true);
      expect(opted.body.rows[0].amountAccess).toEqual({ state: "withheld", reason: "no-seat" });
    });
    // 다른 계정의 이용권은 이 계정의 값을 열지 않는다.
    await withServer({ grants: notOperator, accountPassReader: accountPassReaderFor([99n]) }, async (server) => {
      const response = await request(server).get(`${path}?include=amount-access`);
      expect(response.body.rows[0].rule).toBeNull();
      expect(response.body.rows[0].amountAccess).toEqual({ state: "withheld", reason: "no-seat" });
    });
    await withServer({ grants: notOperator }, async (server) => {
      const response = await request(server).get(`${path}?include=amount-access&include=morning-habit`);
      expect(response.status).toBe(200);
      expect(response.body.rows[0].amountAccess).toEqual({ state: "granted" });
    });
  });

  test("공고가 계정의 자리에 열리지 않으면 공고는 보이고 금액 칸은 비며, 자리 판정을 옛 web이 아는 말로만 싣는다", async () => {
    const noticeSeatReader = noticeSeatReaderFor(["15660"], new Map([[2_797_346n, ["15653"]]]));
    await withServer({ grants: notOperator, noticeSeatReader }, async (server) => {
      const response = await request(server).get(`${path}?include=amount-access`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(response.body.rows).toHaveLength(1);
      expect([response.body.rows[0].rule, response.body.rows[0].market]).toEqual([null, null]);
      expect(JSON.stringify(response.body)).not.toContain("out-of-seat");
    });
  });

  test("기본 화면은 운영자 권한을 묻지 않아 권한 조회 장애와 무관하고, 어휘 밖 품목은 400이다", async () => {
    let asked = 0;
    const broken: OperatorGrantReader = { hasActiveGrant: async () => { asked++; throw new Error("private grant failure"); } };
    await withServer({ grants: broken }, async (server) => {
      expect((await request(server).get(path)).status).toBe(200);
      expect(asked).toBe(0);
    });
    await withServer({ grants: granted }, async (server) => {
      const response = await request(server).get(`${path}?items=${encodeURIComponent("축산")}`);
      expect(response.status).toBe(400);
    });
  });
});

describe("세션의 운영자 표시(배포 중 옛 web 보호)", () => {
  const sessionPath = sessionV1Operations.getCurrentSession.buildPath({ path: undefined });

  test("요청하지 않으면 운영자 여부를 묻지도 싣지도 않고, include=operator일 때만 싣는다", async () => {
    // 옛 web은 query 없이 세션을 읽고 모르는 key가 있으면 응답을 통째로 거부한다. 그 요청에는 새 key가 없어야 한다.
    let asked = 0;
    await withServer({ grants: { hasActiveGrant: async () => { asked++; return true; } } }, async (server) => {
      const plain = await request(server).get(sessionPath);
      expect(plain.status).toBe(200);
      expect(plain.body.state).toBe("active");
      expect("operator" in plain.body).toBe(false);
      expect(asked).toBe(0);
      const opted = await request(server).get(`${sessionPath}?include=operator`);
      expect(opted.status).toBe(200);
      expect(opted.body).toMatchObject({ state: "active", operator: true });
      expect((await request(server).get(`${sessionPath}?include=everything`)).status).toBe(400);
    });
  });
});

describe("운영자 둘러보기 HTTP 경계", () => {
  const browsed: OperatorFirmMarketRecord = {
    supplierPartyId: 9_007_199_254_740_993n,
    supplierLabel: "가나식품",
    businessNumber: "9000000016",
    market: {
      rounds: 40,
      areas: [{ area: { codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, rounds: 40 }],
    },
  };
  const firms = (reads: bigint[] = []): OperatorFirmReader => ({
    search: async () => [],
    read: async (supplierPartyId) => {
      reads.push(supplierPartyId);
      return supplierPartyId === browsed.supplierPartyId ? browsed : null;
    },
    identify: async () => null,
  });
  // 둘러보기는 요청자 관심 지역을 읽지 않는다. 읽으면 이 저장소가 실패해 응답이 503이 된다.
  const unreadableRegions = {
    readPreference: async () => { throw new Error("둘러보기는 관심 지역을 읽지 않는다"); },
  } as unknown as RegionPreferenceRepository;

  test("업체를 고르면 그 업체와 공고를 고른 지역을 싣고, 고르지 않은 요청에는 그 key가 없다", async () => {
    await withServer({ grants: granted, firms: firms(), regionPreferenceRepository: unreadableRegions }, async (server) => {
      const response = await request(server).get(`${path}?firm=9007199254740993`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(response.body.browse).toEqual({
        firm: { supplierPartyId: "9007199254740993", supplierLabel: "가나식품", businessNumber: "9000000016" },
        eligibilityAreas: [{ codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
      });
      expect(response.body.rows).toHaveLength(1);
    });
    await withServer({ grants: granted, firms: firms() }, async (server) => {
      const plain = await request(server).get(path);
      expect(plain.status).toBe(200);
      expect("browse" in plain.body).toBe(false);
    });
  });

  test("eaT 공고 id는 둘러보기와 기본 화면 모두 include=external-bid-id일 때만 줄에 싣는다(#1446)", async () => {
    const reader: OpenAuctionReader = {
      listOpen: async (query) => ({
        kind: "page",
        page: {
          auctions: [{ ...row, ...(query.includeExternalBidId === true ? { externalBidId: "900000000001" } : {}) }],
          nextCursor: null, sampleCount: 1, eligibilityMatchedCount: 1, eligibilityUnobservedCount: 0,
          snapshotLineage: null, orgSummaryLineage: null,
        },
      }),
    };
    await withServer({ grants: granted, firms: firms(), reader }, async (server) => {
      for (const target of [`${path}?`, `${path}?firm=9007199254740993&`]) {
        const asked = await request(server).get(`${target}include=external-bid-id`);
        expect(asked.status).toBe(200);
        expect(myBidBoardV1ResponseSchema.safeParse(asked.body).success).toBe(true);
        expect(asked.body.rows[0].externalBidId).toBe("900000000001");
        const plain = await request(server).get(target);
        expect("externalBidId" in plain.body.rows[0]).toBe(false);
      }
    });
  });

  test("없는 업체는 404 Problem이고 형식이 틀린 업체 번호는 400이다", async () => {
    await withServer({ grants: granted, firms: firms() }, async (server) => {
      const missing = await request(server).get(`${path}?firm=5`);
      expect(missing.status).toBe(404);
      expect(missing.headers["content-type"]).toContain("application/problem+json");
      expect(missing.body.code).toBe("NOT_FOUND");
      expect((await request(server).get(`${path}?firm=abc`)).status).toBe(400);
      expect((await request(server).get(`${path}?firm=0`)).status).toBe(400);
    });
  });

  test("운영자가 아니면 업체를 골라도 403이고 업체를 읽지 않으며, 권한 조회 장애는 503이다", async () => {
    const reads: bigint[] = [];
    await withServer({ grants: notOperator, firms: firms(reads) }, async (server) => {
      expect((await request(server).get(`${path}?firm=9007199254740993`)).status).toBe(403);
      expect(reads).toEqual([]);
    });
    await withServer({
      grants: { hasActiveGrant: async () => { throw new Error("private grant failure"); } },
      firms: firms(reads),
    }, async (server) => {
      const response = await request(server).get(`${path}?firm=9007199254740993`);
      expect(response.status).toBe(503);
      expect(JSON.stringify(response.body)).not.toContain("private");
      expect(reads).toEqual([]);
    });
  });
});

describe("학습 맞춤 HTTP 경계(배포 중 옛 web 보호)", () => {
  const haedeul: OperatorFirmMarketRecord = {
    supplierPartyId: 8001n,
    supplierLabel: "해들푸드",
    businessNumber: "9000000016",
    market: {
      rounds: 40,
      areas: [{ area: { codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, rounds: 40 }],
    },
  };
  const firms: OperatorFirmReader = {
    search: async () => [],
    read: async (supplierPartyId) => supplierPartyId === haedeul.supplierPartyId ? haedeul : null,
    identify: async () => null,
  };
  const learnedReader = (asked: bigint[][] = []): LearnedPickReader => ({
    read: async ({ auctionAttemptIds }) => {
      asked.push([...auctionAttemptIds]);
      return {
        valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-10-11T18:10:00Z") },
        byAuction: new Map([[row.auctionAttemptId, {
          kind: "value",
          multipleTenThousandths: 9956,
          memoryRounds: 412,
          model: {
            modelBuildId: 77n,
            sha256: "0123456789abcdef".repeat(4),
            trainedBy: "research-freeze",
            codeVersion: "learned-pick-2026.12.0",
            openedMonth: kstMonth("2026-10"),
            trainingFromMonth: kstMonth("2023-09"),
            trainingThroughMonth: kstMonth("2026-08"),
            validationMonth: kstMonth("2026-09"),
            validationRatioToB0: canonicalDecimal("1.065600", 6),
          },
        }]]),
      };
    },
  });
  const countingDesignations = (reads: number[]): LearnedPickDesignationStore => ({
    workspaceExists: async () => true,
    findCurrent: async () => { reads.push(1); return null; },
    designate: async () => { throw new Error("이 시험은 지정을 쓰지 않는다"); },
  });

  test("include 없이 부르면 머리와 행에 학습 맞춤 key가 없고 학습 지정도 값 표도 읽지 않는다", async () => {
    const reads: number[] = [];
    const asked: bigint[][] = [];
    await withServer({ grants: granted, learnedPickReader: learnedReader(asked), learnedPickDesignationStore: countingDesignations(reads) }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect("learnedPick" in response.body).toBe(false);
      expect("learnedPick" in response.body.rows[0]).toBe(false);
      const habit = await request(server).get(`${path}?include=morning-habit`);
      expect(habit.status).toBe(200);
      expect("learnedPick" in habit.body).toBe(false);
      expect("learnedPick" in habit.body.rows[0]).toBe(false);
    });
    expect(reads).toEqual([]);
    expect(asked).toEqual([]);
  });

  test("운영자가 업체를 둘러보며 include=learned-pick을 주면 학습 지정 없이 그 업체의 학습 값과 모형 근거를 싣는다", async () => {
    const reads: number[] = [];
    await withServer({
      grants: granted,
      firms,
      learnedPickReader: learnedReader(),
      learnedPickDesignationStore: countingDesignations(reads),
    }, async (server) => {
      const response = await request(server).get(`${path}?firm=8001&include=learned-pick`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      // 기초금액 8,756,540원 × 하한율 90% × 배수 0.9956 = 7,846,210.1원을 원 단위로 올린다.
      expect(response.body.rows[0].learnedPick).toEqual({
        firm: {
          state: "learned",
          version: "0123456789ab",
          position: {
            amount: { amount: "7846211.00", currency: "KRW" },
            baseRelativeRate: { value: "89.6040", unit: "percentage-points" },
          },
        },
        others: null,
      });
      expect(response.body.learnedPick).toMatchObject({
        state: "on",
        supplierPartyId: "8001",
        valueBuild: { computedAt: "2026-10-11T18:10:00Z" },
        models: [{ version: "0123456789ab", trainedBy: "research-freeze", openedMonth: "2026-10" }],
        confirmation: { fromMonth: "2026-05", throughMonth: "2026-11" },
      });
    });
    expect(reads).toEqual([]);
  });

  test("운영자 둘러보기에 include=firm-cell을 주면 고객 사업장 칸과 같은 판정의 업체 칸을 싣는다 — 학습 값이 있으면 이번 달 맞춤 대신 학습 값이다(#963)", async () => {
    await withServer({ grants: granted, firms, learnedPickReader: learnedReader(), valueCheckScoreReader: noScore }, async (server) => {
      const response = await request(server).get(`${path}?firm=8001&include=firm-cell&include=learned-pick`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      const [row] = response.body.rows;
      expect(row.firmCell).toEqual({
        state: "value",
        method: "learned",
        position: row.learnedPick.firm.position,
        nationalReason: null,
      });
      // 요청하지 않은 옛 web 응답에는 key가 없다.
      const old = await request(server).get(`${path}?firm=8001`);
      expect(old.body.rows[0]).not.toHaveProperty("firmCell");
    });
  });

  test("이번 달 선정을 읽지 못하면 K2 값을 읽었어도 그 금액으로 메우지 않고 계산하지 못했다고 답한다(#1308)", async () => {
    // 성적 읽기를 주지 않아 선정만 실패한다. 같은 응답의 학습 값은 읽혔다.
    await withServer({ grants: granted, firms, learnedPickReader: learnedReader() }, async (server) => {
      const response = await request(server).get(`${path}?firm=8001&include=firm-cell&include=learned-pick`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(response.body.rows[0].learnedPick.firm.position).toBeDefined();
      expect(response.body.rows[0].firmCell).toEqual({ state: "not-computed" });
    });
  });

  test("include 두 값을 함께 받고 어휘 밖 값은 400이다", async () => {
    await withServer({ grants: granted, firms, learnedPickReader: learnedReader() }, async (server) => {
      const both = await request(server).get(`${path}?firm=8001&include=morning-habit&include=learned-pick`);
      expect(both.status).toBe(200);
      expect(both.body.learnedPick.state).toBe("on");
      expect((await request(server).get(`${path}?include=learned`)).status).toBe(400);
    });
  });

  test("고객 화면의 옛 학습 칸은 운영자 계정이어도 늘 꺼짐이고 학습 값을 싣지 않는다", async () => {
    await withServer({ grants: granted, learnedPickReader: learnedReader() }, async (server) => {
      const response = await request(server).get(`${path}?include=learned-pick`);
      expect(response.status).toBe(200);
      expect(myBidBoardV1ResponseSchema.safeParse(response.body).success).toBe(true);
      expect(response.body.learnedPick).toEqual({ state: "off" });
      expect(response.body.rows[0].learnedPick).toBeNull();
    });
  });

  test("계정의 사업장과 번호표를 읽지 못하면 값 없음으로 삼키지 않고 503 Problem이며 내부 오류를 흘리지 않는다", async () => {
    // 이 시험은 DB 없이 돈다. 등록 목록과 번호표를 읽을 연결이 열리지 않는다.
    await withServer({ grants: granted, learnedPickReader: learnedReader() }, async (server) => {
      const response = await request(server).get(`${path}?include=business-values`);
      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/problem+json");
      expect(JSON.stringify(response.body)).not.toContain("127.0.0.1");
    });
  });
});
