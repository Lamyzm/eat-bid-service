/**
 * @module 책임: 공고 지도 칸 지도 use case(`getAreaTileMap`) — 검토된 칸 배치에 활성 참가제한지역 mart build의 지난 30일 낙찰 숫자를 얹어 전국
 * 시도 칸·시도마다 시군구 칸·칸 밖 코드로 조립하고 50건 판정을 붙인다.
 */
import type { CanonicalDecimal } from "@eatbid/domain";
import { Effect } from "effect";

import type { PercentagePointDifference } from "../domain/percentage-point-difference";
import type { CodeReferenceRecord } from "./auction-reader";
import { figureOf, type AreaFigure } from "./area-market-figure";
import type { AreaTileCodeRecord, AreaTileMapReader, AreaTileNumbersRecord, AreaTileRecentRead } from "./area-tile-map-reader";
import type { AwardPointPeriodBounds } from "./award-points-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import type { MartBuildLineage } from "./mart-build-lineage";

/**
 * 칸 지도 셈 규칙의 판이다. 기간(build 기준 KST 날짜까지 30일)·낙찰 공고만 세는 규칙·시도 칸 묶음·칸 밖 코드 규칙 가운데 하나라도 바꾸면
 * 올린다(AGENTS 7). 50건 하한과 가운데값 규칙은 심화 분석 판(`AREA_MARKET_CALCULATION_VERSION`)과 같은 함수를 쓴다.
 */
export const AREA_TILE_MAP_CALCULATION_VERSION = "area-tile-map-1";

/** 전국 시도 칸 배치 이름이다. `packages/db` 칸 배치 seed `ELIGIBILITY_SIDO_LAYOUT`과 같은 글이다(ADR 0127). */
export const AREA_TILE_SIDO_LAYOUT = "eligibility-sido";

/** 시도 하나의 시군구 칸 배치 이름이다. `packages/db` 칸 배치 seed `eligibilitySigunguLayout`과 같은 꼴이다. */
export function areaTileSigunguLayout(sidoWholeCode: string): string {
  return `eligibility-sigungu:${sidoWholeCode}`;
}

export interface AreaTileFiguresResult {
  readonly awardedCount: number;
  readonly participants: AreaFigure<CanonicalDecimal>;
  readonly aboveFloorPp: AreaFigure<PercentagePointDifference>;
}

export interface AreaTileResult {
  readonly area: CodeReferenceRecord;
  readonly row: number;
  readonly column: number;
  readonly figures: AreaTileFiguresResult;
}

export interface AreaTileGridResult {
  readonly sido: CodeReferenceRecord;
  readonly whole: AreaTileFiguresResult;
  readonly tiles: readonly AreaTileResult[];
}

export interface AreaTileMapResult {
  readonly sidos: readonly AreaTileResult[];
  readonly grids: readonly AreaTileGridResult[];
  readonly unplaced: readonly { readonly area: CodeReferenceRecord; readonly figures: AreaTileFiguresResult }[];
  readonly period: AwardPointPeriodBounds | null;
  readonly meta: {
    readonly lineage: MartBuildLineage | null;
    readonly calculationVersion: string;
    readonly sampleCount: number;
  };
}

const EMPTY_NUMBERS: AreaTileNumbersRecord = {
  awardedCount: 0,
  participants: { value: null, count: 0 },
  aboveFloorPp: { value: null, count: 0 },
};

function figuresOf(numbers: AreaTileNumbersRecord | undefined): AreaTileFiguresResult {
  const read = numbers ?? EMPTY_NUMBERS;
  return { awardedCount: read.awardedCount, participants: figureOf(read.participants), aboveFloorPp: figureOf(read.aboveFloorPp) };
}

/**
 * 칸 배치와 숫자를 합친다. 순수 함수로 둔 까닭은 칸 밖 규칙(어느 코드가 `unplaced`로 가는가)이 화면에서 숫자가 사라지느냐를 가르기 때문이다.
 *
 * - 시도 칸은 전국 배치에 앉은 시도 `전체` 코드이고 숫자는 시도 묶음 숫자다. 시도 칸이 있는 시도마다 시군구 칸 지도를 하나 낸다.
 * - 그려지는 배치(전국 배치와 시도 칸이 있는 시도의 시군구 배치)에 한 칸도 없는 코드는 지도에서 빠진다. 그중 기간에 낙찰 숫자가 있거나 시도
 *   `전체` 코드인 것(옛 `광주/전체`처럼)은 `unplaced`에 남긴다 — 숫자가 조용히 사라지지 않게. 숫자 없는 시군구 코드는 남길 것이 없다.
 */
export function assembleAreaTileMap(
  codes: readonly AreaTileCodeRecord[],
  recent: AreaTileRecentRead | null,
  lineage: MartBuildLineage | null,
): AreaTileMapResult {
  const areaNumbers = recent?.areas ?? new Map<bigint, AreaTileNumbersRecord>();
  const sidoNumbers = recent?.sidos ?? new Map<bigint, AreaTileNumbersRecord>();
  const placementIn = (code: AreaTileCodeRecord, layout: string) => code.placements.find((placement) => placement.layout === layout);

  const sidoCodes = codes.filter((code) => code.wholeSido && placementIn(code, AREA_TILE_SIDO_LAYOUT) !== undefined);
  const drawnLayouts = new Set([AREA_TILE_SIDO_LAYOUT, ...sidoCodes.map((code) => areaTileSigunguLayout(code.area.code))]);

  const sidos = sidoCodes.map((code) => {
    const placement = placementIn(code, AREA_TILE_SIDO_LAYOUT)!;
    return { area: code.area, row: placement.row, column: placement.column, figures: figuresOf(sidoNumbers.get(code.area.codeValueId)) };
  });
  const grids = sidoCodes.map((sido) => {
    const layout = areaTileSigunguLayout(sido.area.code);
    return {
      sido: sido.area,
      whole: figuresOf(areaNumbers.get(sido.area.codeValueId)),
      tiles: codes.flatMap((code) => {
        const placement = placementIn(code, layout);
        return placement === undefined
          ? []
          : [{ area: code.area, row: placement.row, column: placement.column, figures: figuresOf(areaNumbers.get(code.area.codeValueId)) }];
      }),
    };
  });
  const unplaced = codes
    .filter((code) => !code.placements.some((placement) => drawnLayouts.has(placement.layout)))
    .filter((code) => code.wholeSido || (areaNumbers.get(code.area.codeValueId)?.awardedCount ?? 0) > 0)
    .map((code) => ({ area: code.area, figures: figuresOf(areaNumbers.get(code.area.codeValueId)) }));

  return {
    sidos,
    grids,
    unplaced,
    period: recent?.period ?? null,
    meta: {
      lineage: recent === null ? null : lineage,
      calculationVersion: AREA_TILE_MAP_CALCULATION_VERSION,
      sampleCount: recent?.totalAwardedCount ?? 0,
    },
  };
}

export class AreaTileMap {
  constructor(private readonly reader: AreaTileMapReader) {}

  read(): Effect.Effect<AreaTileMapResult, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        // 계보를 먼저 고정하고 그 build id로만 숫자를 읽는다. 문장마다 활성 build를 고르면 그 사이 활성화가 끼어 계보와 숫자가 갈린다.
        const lineage = await this.reader.activeLineage();
        const [codes, recent] = await Promise.all([
          this.reader.codes(),
          lineage === null ? Promise.resolve(null) : this.reader.recentAwarded(lineage.buildId),
        ]);
        return assembleAreaTileMap(codes, recent, lineage);
      },
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }
}
