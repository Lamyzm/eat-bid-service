import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myBidBoardQuerySchema, myBidBoardV1Operations } from "./bid-board.operations";
import { bidBoardRowSchema, myBidBoardV1ResponseSchema } from "./bid-board.response";

const position = (order: number, amount: string, rate: string) => ({
  order,
  amount: { amount, currency: "KRW" },
  baseRelativeRate: { value: rate, unit: "percentage-points" },
});

function boardFixture() {
  return {
    regionPreference: "confirmed",
    asOf: "2026-10-12T00:47:00Z",
    closesBeforeDate: "2026-10-14",
    rule: { version: "2026-10-10", trainedThrough: "2025-12", validatedFrom: "2026-01", validatedThrough: "2026-08" },
    marketPick: {
      version: "2026-10-10",
      windowMonths: 3,
      minimumRounds: 70,
      window: { fromMonth: "2026-07", throughMonth: "2026-09" },
      state: "picked",
      reasons: [],
      marketRounds: 164,
      linkedBusinesses: 2,
      evidence: [{
        from: "2025-01", through: "2025-12", rounds: 681,
        expectedWins: "39.6", ruleExpectedWins: "34.7", currentExpectedWins: "22.4", lotteryExpectedWins: "26.6",
      }],
    },
    rows: [{
      auctionId: "2797346",
      closesAt: "2026-10-13T01:00:00Z",
      organizationLabel: "주촌초등학교",
      title: "(주촌초등학교) 2026년 11월 식재료(육류) 구입 소액수의 공고",
      itemLabel: "육류 , 가금류",
      displayBidNo: "G2026-1013",
      baseAmount: { amount: "8756540.00", currency: "KRW" },
      floorRate: { value: "90.000", unit: "percentage-points" },
      bidCount: 12,
      observedAt: "2026-10-12T00:40:00Z",
      rule: {
        state: "not-applicable",
        reasons: ["participation-below-rule"],
      },
      market: {
        state: "applicable",
        positions: [position(1, "7761885.00", "88.6410"), position(2, "7795773.00", "89.0280")],
        single: position(1, "7761885.00", "88.6410"),
        spares: [position(3, "7753218.00", "88.5420"), position(4, "7770552.00", "88.7400"), position(5, "7779218.00", "88.8390")],
      },
    }],
    truncated: false,
  };
}

describe("오늘 투찰 공개 계약", () => {
  test("목록이 쪽 상한에 닿았는지를 늘 싣는다 — 늦게 마감하는 공고가 빠졌다는 사실은 화면이 말해야 한다", () => {
    expect(myBidBoardV1ResponseSchema.parse({ ...boardFixture(), truncated: true })).toMatchObject({ truncated: true });
    const { truncated: _omitted, ...withoutFlag } = boardFixture();
    expect(myBidBoardV1ResponseSchema.safeParse(withoutFlag).success).toBe(false);
  });

  test("공고 행은 전국 공식과 맞춤 금액을 따로 싣고 왕복한다", () => {
    expect(myBidBoardV1ResponseSchema.parse(boardFixture())).toEqual(boardFixture());
  });

  test("기초금액이 관측되지 않은 행은 두 방법 모두 null로 싣는다", () => {
    const board = boardFixture();
    const row = { ...board.rows[0]!, baseAmount: null, rule: null, market: null };
    expect(myBidBoardV1ResponseSchema.safeParse({ ...board, rows: [row] }).success).toBe(true);
  });

  test("관심 지역을 확인하지 않았으면 행 없이 그 사실만 싣는다", () => {
    const unconfirmed = { regionPreference: "unconfirmed", asOf: "2026-10-12T00:47:00Z", rows: [] };
    expect(myBidBoardV1ResponseSchema.safeParse(unconfirmed).success).toBe(true);
    expect(myBidBoardV1ResponseSchema.safeParse({ ...unconfirmed, rows: boardFixture().rows }).success).toBe(false);
  });

  test("사업장 지역 기준은 opt-in query이고 그때만 사업장마다 지역과 출처를 싣는다 — 옛 web 응답에는 key가 없다", () => {
    expect(myBidBoardQuerySchema.parse({ areaBasis: "business" })).toEqual({ areaBasis: "business" });
    expect(myBidBoardQuerySchema.safeParse({ areaBasis: "preference" }).success).toBe(false);
    const kimhae = { codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
    const withAreas = {
      ...boardFixture(),
      businessAreas: [
        { registeredBusinessId: "1", source: "past-bids", eligibilityAreas: [kimhae] },
        { registeredBusinessId: "2", source: "unset", eligibilityAreas: [] },
      ],
    };
    expect(myBidBoardV1ResponseSchema.safeParse(withAreas).success).toBe(true);
    expect(myBidBoardV1ResponseSchema.safeParse({
      ...withAreas,
      businessAreas: [{ registeredBusinessId: "1", source: "interest", eligibilityAreas: [kimhae] }],
    }).success).toBe(false);
    // 옛 갈래에는 이 key가 없다. 관심 지역 미확정 응답에 사업장 지역이 섞이지 않는다.
    expect(myBidBoardV1ResponseSchema.safeParse({
      regionPreference: "unconfirmed", asOf: "2026-10-12T00:47:00Z", rows: [], businessAreas: [],
    }).success).toBe(false);
  });

  test("맞춤 칸의 예비 순위는 셋까지이고 계약에 없는 확률 필드를 받지 않는다", () => {
    const board = boardFixture();
    const market = board.rows[0]!.market;
    const four = { ...board.rows[0]!, market: { ...market, spares: [...market.spares, market.spares[0]!] } };
    expect(myBidBoardV1ResponseSchema.safeParse({ ...board, rows: [four] }).success).toBe(false);
    const withProbability = { ...board.rows[0]!, market: { ...market, winProbability: "5.4" } };
    expect(myBidBoardV1ResponseSchema.safeParse({ ...board, rows: [withProbability] }).success).toBe(false);
  });

  test("품목만 query로 받고 지역은 받지 않는다", () => {
    expect(myBidBoardQuerySchema.parse({ items: ["육류", "가금류"] })).toEqual({ items: ["육류", "가금류"] });
    expect(myBidBoardQuerySchema.parse({ items: "육류" })).toEqual({ items: ["육류"] });
    expect(myBidBoardQuerySchema.safeParse({ items: "축산" }).success).toBe(false);
    expect(myBidBoardQuerySchema.safeParse({ eligibilityArea: "15653" }).success).toBe(false);
  });

  test("둘러볼 업체는 숫자 id로만 받는다 — 이름이나 사업자번호로 업체를 가리키지 않는다", () => {
    expect(myBidBoardQuerySchema.parse({ firm: "8001" })).toEqual({ firm: "8001" });
    expect(myBidBoardQuerySchema.safeParse({ firm: "0" }).success).toBe(false);
    expect(myBidBoardQuerySchema.safeParse({ firm: "해들푸드" }).success).toBe(false);
    expect(myBidBoardQuerySchema.safeParse({ firm: "123-45-67890" }).success).toBe(false);
  });

  test("둘러보기 머리는 요청할 때만 싣고 업체 하나와 그 업체가 넣은 지역 코드를 왕복한다", () => {
    const browse = {
      firm: { supplierPartyId: "8001", supplierLabel: "가나식품", businessNumber: "1234567890" },
      eligibilityAreas: [{ codeValueId: "15653", code: "4825", scheme: "eat:eligibility-area", label: "김해시" }],
    };
    expect(myBidBoardV1ResponseSchema.parse({ ...boardFixture(), browse })).toEqual({ ...boardFixture(), browse });
    // 둘러보기 없는 응답은 옛 모양 그대로다. 옛 web이 strict 응답 검증으로 깨지지 않게 key를 늘 싣지 않는다.
    expect("browse" in myBidBoardV1ResponseSchema.parse(boardFixture())).toBe(false);
    const named = { ...browse, firm: { ...browse.firm, canonicalName: "가나식품" } };
    expect(myBidBoardV1ResponseSchema.safeParse({ ...boardFixture(), browse: named }).success).toBe(false);
  });

  test("bid-board 경로를 server 소유 operation 하나에서 파생한다", () => {
    const operation = myBidBoardV1Operations.getMyBidBoard;
    expect(operation.buildPath({ path: undefined })).toBe("/api/v1/me/bid-board");
    expect(operation.problemResponses[403]).toBeDefined();
    expect(operation.problemResponses[404]).toBeDefined();
    const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === "getMyBidBoard");
    expect(found).toHaveLength(1);
    expect(found[0]?.implementationOwner).toBe("server");
  });

  test("eaT 공고 id를 모르는 옛 web 계약은 그 칸이 있는 줄을 거절하므로 물은 줄에만 싣는다(#1446)", () => {
    const [plain] = boardFixture().rows;
    const asked = { ...plain, externalBidId: "900000000001" };
    const oldWebRowSchema = bidBoardRowSchema.omit({ externalBidId: true });
    expect(oldWebRowSchema.safeParse(asked).error?.issues).toMatchObject([{ code: "unrecognized_keys", keys: ["externalBidId"] }]);
    expect(oldWebRowSchema.safeParse(plain).success).toBe(true);
    expect(bidBoardRowSchema.safeParse(plain).success).toBe(true);
    expect(bidBoardRowSchema.parse(asked).externalBidId).toBe("900000000001");
    expect(myBidBoardQuerySchema.parse({ include: ["firm-cell", "external-bid-id"] })).toEqual({ include: ["firm-cell", "external-bid-id"] });
  });
});

describe("오늘 투찰 학습 맞춤 공개 계약", () => {
  const learnedHead = {
    state: "on",
    supplierPartyId: "8001",
    valueBuild: { computedAt: "2026-12-05T18:10:00Z" },
    models: [{
      version: "0123456789ab",
      trainedBy: "research-freeze",
      codeVersion: "learned-pick-2026.12.0",
      openedMonth: "2026-12",
      trainingFromMonth: "2023-11",
      trainingThroughMonth: "2026-10",
      validationMonth: "2026-11",
      validationRatioToB0: "1.0656",
    }],
    confirmation: {
      fromMonth: "2026-05",
      throughMonth: "2026-11",
      evidence: [{
        scope: "national",
        expectedWinsRatioToB0: "1.0656",
        expectedWinsRatioLower: "1.0617",
        expectedWinsRatioUpper: "1.0696",
        replayWins: 88139,
        replayWinsB0: 81597,
        realizedOverExpected: "0.842",
        realizedOverExpectedB0: "0.839",
      }],
    },
  };
  const learnedCell = {
    firm: {
      state: "learned",
      version: "0123456789ab",
      position: { amount: { amount: "7846211.00", currency: "KRW" }, baseRelativeRate: { value: "89.6040", unit: "percentage-points" } },
    },
    others: null,
  };
  const withLearned = (head: unknown, cell: unknown) => {
    const board = boardFixture();
    return { ...board, learnedPick: head, rows: [{ ...board.rows[0]!, learnedPick: cell }] };
  };

  test("학습 맞춤을 고르는 include는 한 값도 배열로 받고, 아침 갱신과 함께 고를 수 있으며 어휘 밖 값은 받지 않는다", () => {
    expect(myBidBoardQuerySchema.parse({ include: "learned-pick" })).toEqual({ include: ["learned-pick"] });
    expect(myBidBoardQuerySchema.parse({ include: ["morning-habit", "learned-pick"] }))
      .toEqual({ include: ["morning-habit", "learned-pick"] });
    expect(myBidBoardQuerySchema.parse({})).toEqual({});
    expect(myBidBoardQuerySchema.safeParse({ include: "learned" }).success).toBe(false);
    expect(myBidBoardQuerySchema.safeParse({ include: [] }).success).toBe(false);
  });

  test("머리와 행의 학습 맞춤 칸을 왕복하고, 요청하지 않은 응답에는 두 key가 없다", () => {
    const board = withLearned(learnedHead, learnedCell);
    expect(myBidBoardV1ResponseSchema.parse(board)).toEqual(board);
    const plain = myBidBoardV1ResponseSchema.parse(boardFixture());
    expect("learnedPick" in plain).toBe(false);
    expect(plain.regionPreference === "confirmed" && "learnedPick" in plain.rows[0]!).toBe(false);
    expect(myBidBoardV1ResponseSchema.parse(withLearned({ state: "off" }, null)).regionPreference).toBe("confirmed");
  });

  test("물러선 칸은 까닭과 그 업체 혼자의 한 장을, 그것도 없으면 까닭과 맞춤을 못 고른 이유만 싣는다", () => {
    const fallback = { state: "fallback", fallbackReason: "auction-inputs-changed", position: learnedCell.firm.position };
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, { ...learnedCell, firm: fallback })).success).toBe(true);
    const closed = { state: "not-applicable", fallbackReason: "no-value", reasons: ["market-rounds-below-minimum"] };
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, { ...learnedCell, firm: closed })).success).toBe(true);
    const unknownReason = { ...fallback, fallbackReason: "model-stale" };
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, { ...learnedCell, firm: unknownReason })).success).toBe(false);
  });

  test("값마다의 예측 확률이나 기대 낙찰은 싣지 않는다 — 고르는 순간 잰 기대라 낙관적이다", () => {
    const withExpected = { ...learnedCell, firm: { ...learnedCell.firm, expected: "0.42" } };
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, withExpected)).success).toBe(false);
    const fullHash = { ...learnedCell, firm: { ...learnedCell.firm, version: "0123456789abcdef".repeat(4) } };
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, fullHash)).success).toBe(false);
  });

  test("다른 사업장 칸은 지금 맞춤 칸과 같은 모양이다", () => {
    const others = boardFixture().rows[0]!.market;
    expect(myBidBoardV1ResponseSchema.safeParse(withLearned(learnedHead, { ...learnedCell, others })).success).toBe(true);
  });
});
