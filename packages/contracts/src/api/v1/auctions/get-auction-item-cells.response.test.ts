import { describe, expect, test } from "bun:test";

import { auctionItemCellsV1ResponseSchema } from "./get-auction-item-cells.response";
import { auctionV1Operations } from "./operations";

const rate = (value: string) => ({ value, unit: "percentage-points" as const });
const statistics = {
  medianBaseAmount: { amount: "12340000.00", currency: "KRW" as const },
  medianBidderCount: 68,
};
const area = { codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };

export const itemCellsFixture = () => ({
  organization: { period: { from: "2025-12-01", to: "2026-11-30" }, counts: { roundCount: 0, statistics: null }, priorRoundCount: 0 },
  result: {
    kind: "cells",
    area,
    areas: [area],
    floorRate: { value: "90.000", unit: "percentage-points" },
    period: { from: "2026-09-01", to: "2026-11-30" },
    auctionItems: { kind: "items", items: ["육류"] },
    cells: [
      { items: { kind: "items", items: ["육류"] }, matchesAuction: true, roundCount: 112, statistics },
      { items: { kind: "no-item-restriction" }, matchesAuction: false, roundCount: 81, statistics },
      { items: { kind: "items", items: ["육류", "가금류"] }, matchesAuction: false, roundCount: 3, statistics: null },
    ],
    areaTotal: { roundCount: 196, statistics },
    unknownItemRoundCount: 0,
  },
  meta: {
    build: {
      buildId: "629", sourceReleaseId: null, calcVersion: "r13", computedAt: "2026-12-09T11:40:05Z",
      coverage: "complete", regionScheme: null,
    },
  },
});

describe("공고 칸 요약 공개 계약", () => {
  test("칸·지역 전체·계보를 손실 없이 보존한다", () => {
    const data = itemCellsFixture();
    expect(auctionItemCellsV1ResponseSchema.parse(data)).toEqual(data);
  });

  test("품목 제한 없음을 빈 원자 배열로 대신하지 않는다", () => {
    const data = itemCellsFixture();
    const cells = data.result.cells as unknown[];
    cells[1] = { ...data.result.cells[1], items: { kind: "items", items: [] } };
    expect(auctionItemCellsV1ResponseSchema.safeParse(data).success).toBe(false);
  });

  test("어휘 밖 품목 낱말과 묶음 이름을 원자로 받지 않는다", () => {
    const data = itemCellsFixture();
    data.result.cells[0]!.items = { kind: "items", items: ["축산"] } as never;
    expect(auctionItemCellsV1ResponseSchema.safeParse(data).success).toBe(false);
  });

  test("칸을 정할 수 없는 공고는 사유만 싣는다", () => {
    const meta = itemCellsFixture().meta;
    for (const kind of ["area-unobserved", "floor-rate-unobserved"]) {
      expect(auctionItemCellsV1ResponseSchema.safeParse({ organization: null, result: { kind }, meta }).success).toBe(true);
    }
  });

  test("다른 업체 식별자를 칸에 실을 자리가 없다", () => {
    const data = itemCellsFixture();
    const withSupplier = { ...data.result.cells[0], supplierPartyIds: ["10"] };
    (data.result.cells as unknown[])[0] = withSupplier;
    expect(auctionItemCellsV1ResponseSchema.safeParse(data).success).toBe(false);
  });

  test("낙찰 값 분포를 칸에 실을 자리가 없다", () => {
    const data = itemCellsFixture();
    data.result.cells[0]!.statistics = { ...statistics, medianAward: rate("90.1127") } as never;
    expect(auctionItemCellsV1ResponseSchema.safeParse(data).success).toBe(false);
  });

  test("공고 칸 요약 경로를 operation 하나에서 파생한다", () => {
    const operation = auctionV1Operations.itemCells;
    expect(operation.operationId).toBe("getAuctionItemCells");
    expect(operation.querySchema.parse(undefined)).toEqual({});
    expect(operation.querySchema.safeParse({ area: "015" }).success).toBe(false);
  });
});
