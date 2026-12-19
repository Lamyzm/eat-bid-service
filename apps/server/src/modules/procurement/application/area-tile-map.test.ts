import { describe, expect, test } from "bun:test";
import { areaTileMapV1ResponseSchema } from "@eatbid/contracts";
import { canonicalDecimal, Temporal } from "@eatbid/domain";

import { percentagePointDifference } from "../domain/percentage-point-difference";
import { kstDate } from "../domain/kst-day";
import { toAreaTileMapResponse } from "../presentation/http/area-tile-map.presenter";
import { AREA_TILE_MAP_CALCULATION_VERSION, assembleAreaTileMap } from "./area-tile-map";
import type { AreaTileCodeRecord, AreaTileNumbersRecord, AreaTileRecentRead } from "./area-tile-map-reader";
import type { MartBuildLineage } from "./mart-build-lineage";

const code = (id: bigint, text: string, placements: AreaTileCodeRecord["placements"] = []): AreaTileCodeRecord => ({
  area: { codeValueId: id, code: text, scheme: "eat:eligibility-area", label: null },
  wholeSido: text.endsWith("000"),
  placements,
});

const numbers = (awardedCount: number, participants = awardedCount, pp = awardedCount): AreaTileNumbersRecord => ({
  awardedCount,
  participants: { value: participants === 0 ? null : canonicalDecimal("4.5", 1), count: participants },
  aboveFloorPp: { value: pp === 0 ? null : percentagePointDifference("0.1501"), count: pp },
});

const lineage: MartBuildLineage = {
  buildId: 926n, sourceReleaseId: "00000000-0000-4000-9000-000000000926", calcVersion: "mart-r13",
  computedAt: Temporal.Instant.from("2026-12-14T03:05:00Z"), coverage: null, regionScheme: "eat:eligibility-area",
};

const codes = [
  code(1n, "05000"), // 옛 광주 전체: 칸 없음
  code(2n, "13000"), // 옛 전남 전체: 칸 없음, 숫자도 없음
  code(3n, "15000", [{ layout: "eligibility-sido", row: 3, column: 3 }]),
  code(4n, "15653", [{ layout: "eligibility-sigungu:15000", row: 1, column: 5 }]),
  code(5n, "15714", [{ layout: "eligibility-sigungu:15000", row: 1, column: 4 }]),
  code(6n, "15999"), // 배치 없는 새 시군구 코드
  code(7n, "15998"), // 배치도 숫자도 없는 시군구 코드
  code(8n, "16700", [{ layout: "eligibility-sigungu:16000", row: 1, column: 0 }]), // 시도 칸이 없는 시도의 배치
];

const recent: AreaTileRecentRead = {
  period: { fromKst: kstDate("2026-11-15"), throughKst: kstDate("2026-12-14") },
  areas: new Map([[1n, numbers(3)], [3n, numbers(10)], [4n, numbers(60)], [6n, numbers(2)], [8n, numbers(1)]]),
  sidos: new Map([[3n, numbers(65, 55, 49)]]),
  totalAwardedCount: 71,
};

describe("공고 지도 칸 지도 조립(#1148)", () => {
  test("시도 칸은 시도 묶음 숫자를, 시군구 칸은 코드 숫자를, 시도 전체 코드 자신은 whole을 갖고 50건 판정은 칸마다 한다", () => {
    const result = assembleAreaTileMap(codes, recent, lineage);
    expect<unknown>(result.sidos).toEqual([{
      area: codes[2]!.area, row: 3, column: 3,
      figures: {
        awardedCount: 65,
        participants: { kind: "value", value: "4.5", count: 55 },
        aboveFloorPp: { kind: "too-few", count: 49 },
      },
    }]);
    expect(result.grids).toHaveLength(1);
    const grid = result.grids[0]!;
    expect(grid.sido).toEqual(codes[2]!.area);
    expect(grid.whole).toEqual({ awardedCount: 10, participants: { kind: "too-few", count: 10 }, aboveFloorPp: { kind: "too-few", count: 10 } });
    expect(grid.tiles.map((tile) => [tile.area.code, tile.row, tile.column, tile.figures.awardedCount])).toEqual([
      ["15653", 1, 5, 60], ["15714", 1, 4, 0],
    ]);
    expect<unknown>(grid.tiles[0]!.figures.aboveFloorPp).toEqual({ kind: "value", value: "0.1501", count: 60 });
  });

  test("그려지는 배치에 칸이 없는 코드 중 옛 시도 전체 코드와 숫자가 있는 코드만 칸 밖에 남는다", () => {
    const result = assembleAreaTileMap(codes, recent, lineage);
    expect(result.unplaced.map((entry) => [entry.area.code, entry.figures.awardedCount])).toEqual([
      // 05000·13000은 옛 시도 전체 코드라 숫자가 없어도 남는다. 15998은 숫자가 없어 뺀다. 16700은 시도 칸이 없는 시도의 배치라
      // 그려지지 않으므로 숫자가 칸 밖에 남는다.
      ["05000", 3], ["13000", 0], ["15999", 2], ["16700", 1],
    ]);
  });

  test("meta는 계보·셈 판·기간 안 낙찰 공고 수를 싣고 응답이 공개 계약을 통과한다", () => {
    const response = areaTileMapV1ResponseSchema.parse(toAreaTileMapResponse(assembleAreaTileMap(codes, recent, lineage)));
    expect(response.period).toEqual({ fromKst: "2026-11-15", throughKst: "2026-12-14" });
    expect(response.meta).toEqual({
      lineage: {
        buildId: "926", sourceReleaseId: "00000000-0000-4000-9000-000000000926", calcVersion: "mart-r13",
        computedAt: "2026-12-14T03:05:00Z", coverage: null, regionScheme: "eat:eligibility-area",
      },
      calculationVersion: AREA_TILE_MAP_CALCULATION_VERSION,
      sampleCount: 71,
    });
    expect(response.grids[0]!.tiles[0]).toEqual({
      area: { codeValueId: "4", code: "15653", scheme: "eat:eligibility-area", label: null }, row: 1, column: 5,
      figures: {
        awardedCount: 60,
        participants: { kind: "value", value: "4.5", count: 60 },
        aboveFloorPp: { kind: "value", value: { value: "0.1501", unit: "percentage-points" }, count: 60 },
      },
    });
  });

  test("활성 build가 없으면 칸 배치는 그대로 내고 기간·계보는 null, 숫자는 모두 0·too-few다", () => {
    const response = areaTileMapV1ResponseSchema.parse(toAreaTileMapResponse(assembleAreaTileMap(codes, null, null)));
    expect(response.period).toBeNull();
    expect(response.meta.lineage.buildId).toBeNull();
    expect(response.meta.sampleCount).toBe(0);
    expect(response.sidos.map((tile) => [tile.area.code, tile.figures.awardedCount])).toEqual([["15000", 0]]);
    expect(response.grids[0]!.tiles.every((tile) => tile.figures.awardedCount === 0 && tile.figures.participants.kind === "too-few")).toBe(true);
    expect(response.unplaced.map((entry) => entry.area.code)).toEqual(["05000", "13000"]);
  });
});
