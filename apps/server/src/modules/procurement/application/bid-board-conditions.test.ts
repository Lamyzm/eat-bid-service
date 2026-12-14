import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { BidBoardArrivalQuery, BidBoardArrivalReader, BidBoardArrivals } from "./bid-board-arrival-reader";
import type { BidBoardFacetQuery, BidBoardFacetReader } from "./bid-board-facet-reader";
import { BidBoardBusinessNotOwned, NO_BID_BOARD_CONDITIONS, resolveBidBoardScope, type BidBoardConditions } from "./bid-board-scope";
import type { BusinessAreaRecord } from "./business-area-reader";
import { GetMyBidBoardFacets } from "./get-my-bid-board-facets";
import { ListMyBidBoardArrivals } from "./list-my-bid-board-arrivals";
import { area, principal } from "../../../../fixtures/get-my-bid-board.fixture";

const clock = fixedClock(Temporal.Instant.from("2026-11-18T00:30:00Z"));

const areasOf = (registeredBusinessId: bigint, ...codeValueIds: bigint[]): BusinessAreaRecord => ({
  registeredBusinessId,
  source: codeValueIds.length === 0 ? "unset" : "past-bids",
  areas: codeValueIds.map((id) => area(id, `지역 ${id}`)),
});

/** 101은 1·2 지역, 102는 2·3 지역, 103은 지역을 정하지 않았다. */
const account = [areasOf(101n, 1n, 2n), areasOf(102n, 2n, 3n), areasOf(103n)];
const businessAreas = { read: async () => account };

const conditions = (overrides: Partial<BidBoardConditions> = {}): BidBoardConditions => ({ ...NO_BID_BOARD_CONDITIONS, ...overrides });

describe("넣을 공고 범위 풀기", () => {
  test("고른 것이 없으면 계정 사업장 지역 전부다", () => {
    const scope = resolveBidBoardScope(account, conditions());
    expect([...scope.codeValueIds].sort()).toEqual([1n, 2n, 3n]);
    expect(scope.businesses.map((business) => business.registeredBusinessId)).toEqual([101n, 102n, 103n]);
  });

  test("고른 사업장 지역과 고른 참가제한지역의 교집합이고, 계정 밖 지역은 넓히지 않는다", () => {
    const scope = resolveBidBoardScope(account, conditions({ businessIds: [101n], eligibilityAreaIds: [2n, 3n, 99n] }));
    expect(scope.codeValueIds).toEqual([2n]);
  });

  test("남의 사업장이 하나라도 섞이면 거절한다", () => {
    expect(() => resolveBidBoardScope(account, conditions({ businessIds: [101n, 7n] }))).toThrow(BidBoardBusinessNotOwned);
  });
});

describe("넣을 공고 조건 건수(facets)", () => {
  test("각 축은 자기 조건만 빼고 센다 — 사업장 칸은 고른 지역을, 지역 칸은 고른 사업장을 건다", async () => {
    const asked: BidBoardFacetQuery[] = [];
    const reader: BidBoardFacetReader = {
      count: async (query) => {
        asked.push(query);
        return {
          openAuctionBuildId: 31n,
          total: 4,
          byBusiness: new Map([[101n, 4]]),
          byArea: new Map([[2n, 4]]),
          byItem: new Map([["육류", 3]]),
          byDue: new Map([["30d", 4]]),
        };
      },
    };
    const record = await new EffectRunner().run(new GetMyBidBoardFacets(reader, businessAreas, clock).execute({
      principal,
      conditions: conditions({ businessIds: [101n], eligibilityAreaIds: [2n] }),
    }));
    const [query] = asked;
    expect(query?.selectedAreaIds).toEqual([2n]);
    expect(query?.businessAreaIds).toEqual([
      { businessId: 101n, areaIds: [2n] },
      { businessId: 102n, areaIds: [2n] },
      { businessId: 103n, areaIds: [] },
    ]);
    expect(query?.areaCandidates).toEqual([1n, 2n]);
    // 빠진 칸은 0건으로 채워 화면이 칩을 숨기지 않게 한다.
    expect(record.byBusiness).toEqual([{ businessId: 101n, count: 4 }, { businessId: 102n, count: 0 }, { businessId: 103n, count: 0 }]);
    expect(record.byArea.map((entry) => entry.eligibilityAreaId).sort()).toEqual([1n, 2n, 3n]);
    expect(record.byItem).toHaveLength(8);
    expect(record.byDue.map((entry) => entry.due)).toEqual(["today", "3d", "7d", "30d"]);
    expect([record.total, record.openAuctionBuildId]).toEqual([4, 31n]);
  });

  test("마감 칩 창은 누적이고 고른 칩이 목록 창이다", async () => {
    const asked: BidBoardFacetQuery[] = [];
    const reader: BidBoardFacetReader = {
      count: async (query) => {
        asked.push(query);
        return { openAuctionBuildId: null, total: 0, byBusiness: new Map(), byArea: new Map(), byItem: new Map(), byDue: new Map() };
      },
    };
    await new EffectRunner().run(new GetMyBidBoardFacets(reader, businessAreas, clock).execute({ principal, conditions: conditions({ due: "7d" }) }));
    const ends = asked[0]!.dues.map((due) => due.closesBefore);
    for (let index = 1; index < ends.length; index += 1) expect(Temporal.Instant.compare(ends[index - 1]!, ends[index]!)).toBe(-1);
    expect(asked[0]!.closesBefore.toString()).toBe(asked[0]!.dues.find((due) => due.due === "7d")!.closesBefore.toString());
  });

  test("남의 사업장이면 세지 않고 거절한다", async () => {
    let counted = false;
    const reader: BidBoardFacetReader = { count: async () => { counted = true; throw new Error("세면 안 된다"); } };
    await expect(new EffectRunner().run(new GetMyBidBoardFacets(reader, businessAreas, clock).execute({
      principal,
      conditions: conditions({ businessIds: [9n] }),
    }))).rejects.toBeInstanceOf(BidBoardBusinessNotOwned);
    expect(counted).toBe(false);
  });
});

describe("넣을 공고 바뀐 줄(arrivals)", () => {
  const run = (answer: BidBoardArrivals, asked: BidBoardArrivalQuery[] = []) => new EffectRunner().run(new ListMyBidBoardArrivals(
    { listArrivals: async (query) => { asked.push(query); return answer; } } satisfies BidBoardArrivalReader,
    businessAreas,
    clock,
  ).execute({ principal, conditions: conditions({ businessIds: [102n] }), sinceBuildId: 30n }));

  test("새 줄은 id와 들어온 시각만 내고 어느 build까지 봤는지 알린다", async () => {
    const asked: BidBoardArrivalQuery[] = [];
    const arrivedAt = Temporal.Instant.from("2026-11-18T00:20:00Z");
    const record = await run({ kind: "rows", ids: [{ auctionAttemptId: 5n, arrivedAt }], throughBuildId: 31n }, asked);
    expect(record).toEqual({ kind: "rows", ids: [{ auctionAttemptId: 5n, arrivedAt }], throughBuildId: 31n, asOf: clock.now() });
    // 목록과 같은 조건 — 고른 사업장의 지역만 — 으로 비교한다.
    expect([[...(asked[0]!.open.eligibilityAreaCodeValueIds ?? [])].sort(), asked[0]!.sinceBuildId, asked[0]!.limit]).toEqual([[2n, 3n], 30n, 100]);
  });

  test("보낸 build를 비교할 수 없거나 줄이 너무 많으면 다시 읽기다", async () => {
    expect((await run({ kind: "unknown-build" })).kind).toBe("reload");
    expect((await run({ kind: "too-many" })).kind).toBe("reload");
  });
});
