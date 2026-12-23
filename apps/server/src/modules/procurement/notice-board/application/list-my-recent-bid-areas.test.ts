import { describe, expect, test } from "bun:test";

import { fixedClock, Temporal } from "@eatbid/domain";

import { area, linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../../account/application/account-repository";
import { toMyRecentBidAreasResponse } from "../presentation/http/notice-values.presenter";
import { ListMyRecentBidAreas, RECENT_BID_AREA_LIMIT } from "./list-my-recent-bid-areas";
import type { RecentBidAreaReader } from "./recent-bid-area-reader";

const unobserved = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId),
  supplier: { kind: "unobserved" },
});

function subject(businesses: readonly RegisteredBusinessRecord[], asked: Parameters<RecentBidAreaReader["countAreas"]>[1][]) {
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  return new ListMyRecentBidAreas(
    snapshot,
    { find: async () => ({ kind: "not-found" }), list: async () => businesses },
    {
      countAreas: async (_snapshot, input) => {
        asked.push(input);
        return {
          areas: [{ area: area(15653n, "경남/김해시"), count: 7 }, { area: area(15660n, "경남/양산시"), count: 3 }],
          firmRoundLineage: null,
          eligibilityRoundLineage: null,
        };
      },
    },
    fixedClock(Temporal.Instant.from("2026-12-23T03:00:00Z")),
  );
}

const run = (target: ListMyRecentBidAreas, businessIds: readonly bigint[] | null = null) =>
  new EffectRunner().run(target.execute({ workspaceId: 4n, businessIds }));

describe("최근 넣은 지역(listMyRecentBidAreas, #1246)", () => {
  test("고른 사업장들의 원본 업체로 요청 시각에서 거꾸로 잰 90일 창을 세고 이어지지 않은 사업장은 표시만 한다", async () => {
    const asked: Parameters<RecentBidAreaReader["countAreas"]>[1][] = [];
    const record = await run(subject([linked(101n), unobserved(105n), linked(102n)], asked));
    expect(asked).toEqual([{
      supplierPartyIds: [101n, 102n],
      openedFrom: Temporal.Instant.from("2026-09-24T03:00:00Z"),
      openedBefore: Temporal.Instant.from("2026-12-23T03:00:00Z"),
      limit: RECENT_BID_AREA_LIMIT,
    }]);
    const wire = toMyRecentBidAreasResponse(record);
    expect(wire.areas.map((entry) => [entry.area.label, entry.count])).toEqual([["경남/김해시", 7], ["경남/양산시", 3]]);
    expect(wire.businesses).toEqual([
      { businessId: "101", linked: true },
      { businessId: "105", linked: false },
      { businessId: "102", linked: true },
    ]);
    expect(wire.window).toEqual({ openedFrom: "2026-09-24T03:00:00Z", openedBefore: "2026-12-23T03:00:00Z" });
  });

  test("남의 사업장 id를 고르면 사실을 읽기 전에 403이다", async () => {
    const asked: Parameters<RecentBidAreaReader["countAreas"]>[1][] = [];
    await expect(run(subject([linked(101n)], asked), [101n, 999n])).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(asked).toEqual([]);
  });

  test("고른 사업장만 센다", async () => {
    const asked: Parameters<RecentBidAreaReader["countAreas"]>[1][] = [];
    await run(subject([linked(101n), linked(102n)], asked), [102n]);
    expect(asked.map((input) => input.supplierPartyIds)).toEqual([[102n]]);
  });
});
