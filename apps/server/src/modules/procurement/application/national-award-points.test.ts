import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import { percentagePointDifference } from "../domain/percentage-point-difference";
import { ListNationalAwardPoints, nationalAwardItemFilter, type ListNationalAwardPointsInput } from "./national-award-points";
import type { NationalAwardPointsQuery, NationalAwardPointsRead, NationalAwardPointsReader } from "./national-award-points-reader";

const lineage = {
  buildId: 931n,
  sourceReleaseId: "00000000-0000-4000-9000-000000000931",
  calcVersion: "eligibility-round-1",
  computedAt: Temporal.Instant.from("2026-12-14T03:05:00Z"),
  coverage: null,
  regionScheme: "eat:eligibility-area",
};

const input: ListNationalAwardPointsInput = { period: "12m", areaCodeValueIds: null, items: null, itemUnrestricted: null, monthly: false };

function recording(read: NationalAwardPointsRead) {
  const seen: NationalAwardPointsQuery[] = [];
  const reader: NationalAwardPointsReader = {
    read: async (query) => {
      seen.push(query);
      return read;
    },
  };
  return { reader, seen };
}

const point = (openedAt: string, pp: string) => ({ openedAt: Temporal.Instant.from(openedAt), aboveFloorPp: percentagePointDifference(pp) });

describe("전국 낙찰 옅은 점 use case", () => {
  test("품목 거름 조합을 칸 OR 거름으로 바꾼다 — 원자만·원자+제한 없음·제한 없음만·아무것도 없음", () => {
    expect(nationalAwardItemFilter(["육류", "김치류"], null)).toEqual({ kind: "cells", atoms: ["육류", "김치류"], unrestricted: false });
    expect(nationalAwardItemFilter(["육류"], "include")).toEqual({ kind: "cells", atoms: ["육류"], unrestricted: true });
    expect(nationalAwardItemFilter(null, "only")).toEqual({ kind: "cells", atoms: [], unrestricted: true });
    expect(nationalAwardItemFilter(null, null)).toEqual({ kind: "all" });
    // 원자를 고르지 않은 include는 이미 모든 품목이라 거름이 없다.
    expect(nationalAwardItemFilter(null, "include")).toEqual({ kind: "all" });
    expect(nationalAwardItemFilter(["육류", "육류"], null)).toEqual({ kind: "cells", atoms: ["육류"], unrestricted: false });
  });

  test("활성 build가 없으면 점 없이 아홉 칸 모두 0건이고 달별은 요청했을 때만 빈 배열이다", async () => {
    const { reader } = recording({ kind: "no-build" });
    const useCase = new ListNationalAwardPoints(reader);
    const plain = await Effect.runPromise(useCase.execute(input));
    expect(plain).toEqual({
      period: "12m",
      lineage: null,
      bounds: null,
      points: [],
      facets: [
        ...AUCTION_ITEM_ATOMS.map((atom) => ({ item: { kind: "atom" as const, atom }, count: 0 })),
        { item: { kind: "unrestricted" }, count: 0 },
      ],
      monthly: null,
      sampleCount: 0,
    });
    expect((await Effect.runPromise(useCase.execute({ ...input, monthly: true }))).monthly).toEqual([]);
  });

  test("주입한 상한을 reader에 넘기고, 받은 점은 개찰 이른 순으로·칸은 계약 순서로 0건 칸을 채워 낸다", async () => {
    const { reader, seen } = recording({
      kind: "read",
      lineage,
      bounds: { fromKst: kstDate("2025-12-15"), throughKst: kstDate("2026-12-14") },
      points: [point("2026-12-01T02:00:00Z", "0.5000"), point("2026-03-01T02:00:00Z", "0.1000")],
      facets: [{ item: { kind: "unrestricted" }, count: 4 }, { item: { kind: "atom", atom: "김치류" }, count: 2 }],
      monthly: [
        { item: { kind: "unrestricted" }, month: kstMonth("2026-03"), medianAboveFloorPp: percentagePointDifference("0.1000"), count: 1 },
        { item: { kind: "atom", atom: "김치류" }, month: kstMonth("2026-12"), medianAboveFloorPp: percentagePointDifference("0.5000"), count: 1 },
        { item: { kind: "atom", atom: "김치류" }, month: kstMonth("2026-03"), medianAboveFloorPp: percentagePointDifference("0.1000"), count: 1 },
      ],
      sampleCount: 7,
    });
    const record = await Effect.runPromise(new ListNationalAwardPoints(reader, 2).execute({
      ...input,
      areaCodeValueIds: [7651n],
      items: ["김치류"],
      itemUnrestricted: "include",
      monthly: true,
    }));
    expect(seen).toEqual([{
      period: "12m",
      areaCodeValueIds: [7651n],
      itemFilter: { kind: "cells", atoms: ["김치류"], unrestricted: true },
      monthly: true,
      limit: 2,
    }]);
    // 표본 수가 점 수보다 크면 화면은 표본임을 안다.
    expect(record.sampleCount).toBe(7);
    expect(record.points.map((row) => row.openedAt.toString())).toEqual(["2026-03-01T02:00:00Z", "2026-12-01T02:00:00Z"]);
    expect(record.facets.map((facet) => facet.count)).toEqual([0, 0, 0, 0, 0, 2, 0, 0, 4]);
    expect(record.monthly?.map((row) => [row.item.kind === "atom" ? row.item.atom : "제한 없음", row.month])).toEqual([
      ["김치류", "2026-03"], ["김치류", "2026-12"], ["제한 없음", "2026-03"],
    ]);
  });

  test("상한을 주지 않으면 계약 상한 2만으로 읽고, reader 실패는 의존성 실패로 바꾼다", async () => {
    const { reader, seen } = recording({ kind: "no-build" });
    await Effect.runPromise(new ListNationalAwardPoints(reader).execute(input));
    expect(seen[0]?.limit).toBe(20_000);
    const failing = new ListNationalAwardPoints({ read: () => Promise.reject(new Error("연결 끊김")) });
    const failure = await Effect.runPromise(Effect.flip(failing.execute(input)));
    expect(failure.constructor.name).toBe("ProcurementDependencyUnavailable");
  });
});
