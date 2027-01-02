import { createHash } from "node:crypto";

import { describe, expect, test } from "bun:test";
import { Effect } from "effect";

import { SYNTHETIC_PRINCIPAL, SYNTHETIC_WORKSPACE, syntheticResults } from "../../../../fixtures/synthetic-results.fixture";
import { kstMonth } from "../domain/kst-month";
import { toMyHomeResponse } from "../presentation/http/my-home.presenter";
import { toMyResultPeriodsResponse } from "../presentation/http/my-result-periods.presenter";
import { toMyValueMethodWinsResponse } from "../presentation/http/my-value-method-wins.presenter";
import { toMyWinnerRankingResponse } from "../presentation/http/my-winner-ranking.presenter";
import { toMyResultAuctionsResponse } from "../result-auctions/presentation/http/my-result-auctions.presenter";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import { WHOLE_RECORD } from "./get-my-result-periods";

// 결과 화면의 긴 계산을 조각으로 나눈 일(#1451)이 답을 바꾸지 않았는지 본다. 아래 지문은 나누기 전 코드가 같은 자료로 낸 응답 전체(JSON 글)의 SHA-256이다.
// 셈 규칙이나 응답 칸을 일부러 바꿨으면 바뀐 응답을 확인한 뒤 지문을 새로 적는다.
// 이 자료의 명단에는 금액이 없다. 그래서 금액을 먼저 쓰게 바꾼 뒤에도(#1604) 지문이 같아야 한다 — 금액이 없을 때의 환산이 그대로라는 뜻이다. 계산 버전
// 이름만은 지문을 만든 때의 것으로 되돌려 견준다.
const results = syntheticResults(4_000);
const workspaceId = SYNTHETIC_WORKSPACE;
const fingerprint = (response: unknown) => {
  const text = JSON.stringify(response).replaceAll(AUCTION_LEDGER_CALCULATION_VERSION, "auction-ledger-5");
  return `${text.length}:${createHash("sha256").update(text).digest("hex").slice(0, 24)}`;
};
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const YEAR = { fromMonth: kstMonth("2025-11"), throughMonth: kstMonth("2026-10") };
const EVERY_EXTRA = { wonAmount: true, nearMiss: true, points: true, pointMethods: true, comparedWon: false };
const listInput = {
  workspaceId, businessIds: null, range: WHOLE_RECORD, result: null, compare: null, search: null, cursor: null, ids: null, withCounts: false,
} as const;

describe("결과 화면 다섯 응답의 고치기 전후 비교", () => {
  test("기간 집계는 전체 기간과 좁힌 기간, 사업장을 고른 요청 모두 같은 글자를 낸다", async () => {
    const whole = await run(results.periods.execute({ workspaceId, businessIds: null, include: EVERY_EXTRA }));
    const plain = await run(results.periods.execute({ workspaceId, businessIds: null }));
    const narrowed = await run(results.periods.execute({ workspaceId, businessIds: [4n, 13n], range: YEAR, daysOfMonth: kstMonth("2026-03"), include: EVERY_EXTRA }));
    expect([whole, plain, narrowed].map((record) => fingerprint(toMyResultPeriodsResponse(record)))).toEqual([
      "2379278:da4a5821821efa609b60aed5",
      "231437:4e940528f4399591c9a93ff6",
      "70408:f6c736eaf41c16d314363784",
    ]);
  });

  test("값 방식 집계는 전체 기간의 모든 칸과 놓친 공고 다음 쪽까지 같은 글자를 낸다", async () => {
    const include = { businesses: true, years: true, selectedSource: true };
    const first = await run(results.methodWins.execute({
      workspaceId, businessIds: null, range: { fromMonth: kstMonth("2017-12"), throughMonth: null }, missedMethod: "k2", cursor: null, include,
    }));
    const next = await run(results.methodWins.execute({
      workspaceId, businessIds: null, range: WHOLE_RECORD, missedMethod: "selected", cursor: first.missed!.nextCursor, include,
    }));
    expect([first, next].map((record) => fingerprint(toMyValueMethodWinsResponse(record, { title: true })))).toEqual([
      "94921:5f3a76242679f8ece5a12715",
      "18907:306a31698436868ac85b7443",
    ]);
  });

  test("공고 목록은 거름 없는 쪽, 다음 쪽, 찾기와 비교와 건수를 함께 쓴 쪽이 같은 글자를 낸다", async () => {
    const first = await run(results.auctions.execute(listInput));
    const next = await run(results.auctions.execute({ ...listInput, cursor: first.nextCursor }));
    const filtered = await run(results.auctions.execute({ ...listInput, search: "합성 육류", compare: { filter: "differs", method: "k2" }, withCounts: true }));
    const won = await run(results.auctions.execute({ ...listInput, range: YEAR, businessIds: [5n], result: "won", withCounts: true }));
    expect([first, next, filtered, won].map((record) => fingerprint(toMyResultAuctionsResponse(record, { withTitle: true })))).toEqual([
      "282950:d2f6d69127b45f435d53f058",
      "282520:b4344da3a2f6bb62b82f49a1",
      "90819:b4b8402219de0c7491200816",
      "5447:88f2c9c962b5958e2034c329",
    ]);
  });

  test("공고 몇 개만 다시 읽은 목록은 구간 전체를 읽던 때와 같은 글자를 낸다", async () => {
    // 여러 해에 흩어진 공고, 확장 관측 줄이 있는 공고, 고른 사업장이 넣지 않은 공고, 없는 공고다.
    const ids = [...new Set([0, 1, 7, 2_345, 5_000, 8_800, 9_000, 9_011, 9_100, 9_102, 9_500, 9_700, 9_940, 9_943, 9_970, 9_999].map((index) => results.auctionIds[index]!)), 99n];
    const all = await run(results.auctions.execute({ ...listInput, ids }));
    const some = await run(results.auctions.execute({ ...listInput, ids, businessIds: [4n, 7n], range: YEAR }));
    expect([all, some].map((record) => fingerprint(toMyResultAuctionsResponse(record, { withTitle: true })))).toEqual([
      "26520:b1e4c6abf51727961bf1ced1",
      "3211:a42d14db612f23c533043dcf",
    ]);
  });

  test("낙찰 업체 순위는 누적 순위와 고른 업체의 공고까지 같은 글자를 낸다", async () => {
    const whole = await run(results.ranking.execute({
      workspaceId, businessIds: null, range: { fromMonth: kstMonth("2017-12"), throughMonth: null }, includeCumulative: true, winnerId: 7_001n,
    }));
    const year = await run(results.ranking.execute({ workspaceId, businessIds: [4n], range: WHOLE_RECORD, includeCumulative: true, winnerId: null }));
    expect([whole, year].map((record) => fingerprint(toMyWinnerRankingResponse(record, { collected: true, withTitle: true })))).toEqual([
      "51069:3cf356600a89f6a5d0e7c15b",
      "14703:cbcaab5b74bf9da83dab4656",
    ]);
  });

  test("홈은 같은 글자를 낸다", async () => {
    const home = await run(results.home.execute({ workspaceId, principalId: SYNTHETIC_PRINCIPAL, businessIds: null, includeRegion: true, includeClosingToday: true }));
    expect(fingerprint(toMyHomeResponse(home, { collected: true }))).toBe("63334:449b871897b0e00d4f3c0119");
  });
});
