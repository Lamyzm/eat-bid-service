import { describe, expect, test } from "bun:test";
import { auctionItemCellsV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";

import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { auctionId } from "../../domain/auction-id";
import { kstDate } from "../../domain/kst-day";
import { toAuctionItemCellsResponse } from "../presentation/http/auction-item-cells.presenter";
import { AuctionNotFound } from "../../application/find-auction";
import { FindAuctionItemCells, ItemCellAreaNotOnAuction } from "./find-auction-item-cells";
import type {
  ItemCellAnchorRecord,
  ItemCellCountsRecord,
  ItemCellReader,
  ItemCellWindow,
  OrganizationWindow,
} from "./item-cell-reader";

const 김해 = { codeValueId: 15653n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
const 양산 = { codeValueId: 15670n, code: "15670", scheme: "eat:eligibility-area", label: "경남/양산시" };
const 육류 = { kind: "items" as const, codeValueIds: [1n], atoms: ["육류"] };
const 육류가금류 = { kind: "items" as const, codeValueIds: [1n, 2n], atoms: ["육류", "가금류"] };

function 수(roundCount: number): ItemCellCountsRecord {
  return { roundCount, medianBaseAmount: krw(canonicalDecimal("12340000.00", 2)), medianBidderCount: 68 };
}

const 기준: ItemCellAnchorRecord = {
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  organizationId: 42n,
  openedAt: Temporal.Instant.from("2026-12-14T02:00:00Z"),
  areas: [김해, 양산],
  items: 육류,
};

function 읽기(
  anchor: ItemCellAnchorRecord | null,
  windows: ItemCellWindow[] = [],
  학교: { readonly 공고: number; readonly 앞선공고?: number; readonly 창?: OrganizationWindow[] } = { 공고: 9 },
): ItemCellReader {
  return {
    activeLineage: async () => null,
    findAnchor: async () => anchor,
    tallyOrganization: async (window) => {
      학교.창?.push(window);
      return { ...수(학교.공고), priorRoundCount: 학교.앞선공고 ?? 학교.공고 };
    },
    tally: async (window) => {
      windows.push(window);
      return {
        cells: [
          { items: 육류가금류, ...수(141) },
          { items: { kind: "no-item-restriction" }, ...수(81) },
          { items: 육류, ...수(112) },
          { items: { kind: "items", codeValueIds: [5n], atoms: ["수산물"] }, ...수(4) },
        ],
        total: 수(340),
        unknownItemRoundCount: 2,
      };
    },
  };
}

const runner = new EffectRunner();
const 지금 = fixedClock(Temporal.Instant.from("2026-12-10T00:00:00Z"));

describe("공고 칸 요약 use case", () => {
  test("개찰 달 직전 석 달·고른 지역·같은 하한율로 세고 이 공고 칸을 맨 앞에 둔다", async () => {
    const windows: ItemCellWindow[] = [];
    const result = await runner.run(new FindAuctionItemCells(읽기(기준, windows), 지금).execute({
      auctionId: auctionId(7n),
      areaCodeValueId: null,
    }));
    expect(windows[0]!.from.toString()).toBe("2026-08-31T15:00:00Z");
    expect(windows[0]!.before.toString()).toBe("2026-11-30T15:00:00Z");
    expect(windows[0]!.areaCodeValueId).toBe(15653n);
    if (result.outcome.kind !== "cells") throw new Error("칸이 나와야 한다");
    expect(result.outcome.period).toEqual({ from: kstDate("2026-09-01"), to: kstDate("2026-11-30") });
    expect(result.outcome.cells.map((cell) => cell.matchesAuction)).toEqual([true, false, false, false]);
    expect(result.outcome.cells.map((cell) => cell.roundCount)).toEqual([112, 141, 81, 4]);
  });

  test("같은 공고를 다음 달에 열어도 기준 달은 개찰 달이라 칸이 바뀌지 않는다", async () => {
    const windows: ItemCellWindow[] = [];
    const 나중 = fixedClock(Temporal.Instant.from("2027-02-01T00:00:00Z"));
    await runner.run(new FindAuctionItemCells(읽기(기준, windows), 나중).execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(windows[0]!.from.toString()).toBe("2026-08-31T15:00:00Z");
  });

  test("공고가 다섯 건보다 적은 칸은 가운데 값을 지우고 공고 수는 남긴다", async () => {
    const result = await runner.run(new FindAuctionItemCells(읽기(기준), 지금).execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    if (result.outcome.kind !== "cells") throw new Error("칸이 나와야 한다");
    const 작은칸 = result.outcome.cells.at(-1)!;
    expect(작은칸.roundCount).toBe(4);
    expect(작은칸.medianBaseAmount).toBeNull();
    expect(작은칸.medianBidderCount).toBeNull();
  });

  test("다른 지역을 고르면 그 지역으로 세고, 공고에 없는 지역은 거절한다", async () => {
    const windows: ItemCellWindow[] = [];
    await runner.run(new FindAuctionItemCells(읽기(기준, windows), 지금).execute({ auctionId: auctionId(7n), areaCodeValueId: 15670n }));
    expect(windows[0]!.areaCodeValueId).toBe(15670n);
    const 거절 = runner.run(new FindAuctionItemCells(읽기(기준), 지금).execute({ auctionId: auctionId(7n), areaCodeValueId: 99n }));
    await 거절.then(() => { throw new Error("거절해야 한다"); }, (error: unknown) => expect(error).toBeInstanceOf(ItemCellAreaNotOnAuction));
  });

  test("참가제한지역이나 하한율을 모르면 세지 않고 사유만 낸다", async () => {
    const 지역모름 = await runner.run(new FindAuctionItemCells(읽기({ ...기준, areas: [] }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(지역모름.outcome.kind).toBe("area-unobserved");
    const 하한모름 = await runner.run(new FindAuctionItemCells(읽기({ ...기준, floorRate: null }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(하한모름.outcome.kind).toBe("floor-rate-unobserved");
  });

  test("품목을 모르는 공고는 어느 칸과도 같지 않다", async () => {
    const result = await runner.run(new FindAuctionItemCells(읽기({ ...기준, items: null }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    if (result.outcome.kind !== "cells") throw new Error("칸이 나와야 한다");
    expect(result.outcome.cells.some((cell) => cell.matchesAuction)).toBe(false);
  });

  test("없는 공고는 공고 없음 실패다", async () => {
    await runner.run(new FindAuctionItemCells(읽기(null), 지금).execute({ auctionId: auctionId(7n), areaCodeValueId: null }))
      .then(() => { throw new Error("실패해야 한다"); }, (error: unknown) => expect(error).toBeInstanceOf(AuctionNotFound));
  });

  test("응답은 공개 계약을 통과하고 원자를 화면 순서로 싣는다", async () => {
    const result = await runner.run(new FindAuctionItemCells(읽기(기준), 지금).execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    const response = auctionItemCellsV1ResponseSchema.parse(toAuctionItemCellsResponse(result));
    if (response.result.kind !== "cells") throw new Error("칸이 나와야 한다");
    expect(response.result.cells[1]!.items).toEqual({ kind: "items", items: ["육류", "가금류"] });
    expect(response.result.cells[0]!.statistics?.medianBaseAmount).toEqual({ amount: "12340000.00", currency: "KRW" });
    expect(response.result.cells[3]!.statistics).toBeNull();
    expect(response.result.unknownItemRoundCount).toBe(2);
  });

  test("학교 층은 그 구매기관의 개찰 달 직전 12달 공고를 세고, 지역을 몰라도 선다", async () => {
    const 창: OrganizationWindow[] = [];
    const result = await runner.run(new FindAuctionItemCells(읽기({ ...기준, areas: [] }, [], { 공고: 9, 창 }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(창[0]).toMatchObject({ organizationId: 42n });
    expect(창[0]!.from.toString()).toBe("2025-11-30T15:00:00Z");
    expect(창[0]!.before.toString()).toBe("2026-11-30T15:00:00Z");
    expect(창[0]!.earlierThan.toString()).toBe("2026-12-14T02:00:00Z");
    expect(result.organization?.period).toEqual({ from: kstDate("2025-12-01"), to: kstDate("2026-11-30") });
    expect(result.organization?.counts.roundCount).toBe(9);
    expect(result.outcome.kind).toBe("area-unobserved");
  });

  test("12달 창이 비어도 학교 층을 지우지 않고, 앞선 공고 수를 따로 실어 첫 공고와 가른다", async () => {
    const 첫공고 = await runner.run(new FindAuctionItemCells(읽기(기준, [], { 공고: 0 }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(첫공고.organization?.counts).toEqual({ roundCount: 0, medianBaseAmount: null, medianBidderCount: null });
    expect(첫공고.organization?.priorRoundCount).toBe(0);
    const 오랜만 = await runner.run(new FindAuctionItemCells(읽기(기준, [], { 공고: 0, 앞선공고: 3 }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(오랜만.organization?.priorRoundCount).toBe(3);
    const 모름 = await runner.run(new FindAuctionItemCells(읽기({ ...기준, organizationId: null }), 지금)
      .execute({ auctionId: auctionId(7n), areaCodeValueId: null }));
    expect(모름.organization).toBeNull();
  });
});
