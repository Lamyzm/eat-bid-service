/**
 * @module 책임: 공고 지도 화면의 칸 지도 응답(`getAreaTileMap`) — 검토된 칸 배치(시도 칸·시도마다 시군구 칸)와 칸마다 지난 30일 낙찰
 * 공고 수·보통 참여·낙찰 값 가운데 — 를 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../../atoms/count";
import { martBuildLineageSchema } from "../../../../values/mart-lineage";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../../values/eligibility-area";
import { areaAboveFloorFigureSchema, areaParticipantFigureSchema } from "./area-market.resource";

/** 칸 배치의 행·열 상한이다. 가장 큰 시도 배치(전남광주 시군구)가 5×7이라 넉넉히 둔다. */
export const AREA_TILE_GRID_MAX = 16;

const tileIndexSchema = z.number().int().min(0).max(AREA_TILE_GRID_MAX - 1);

/**
 * 칸 하나의 숫자다. 기간은 응답 `period`(지난 30일) 하나다.
 * - `awardedCount`: 그 지역 코드를 **포함한** 낙찰 공고 수다(함께 연 공고도 센다, ADR 0106 결정 1).
 * - `participants`·`aboveFloorPp`: 같은 낙찰 공고들의 보통 참여와 낙찰 값 가운데다. 표본 50건 미만이면 `too-few`다(ADR 0121 결정 2).
 */
export const areaTileFiguresSchema = z.strictObject({
  awardedCount: nonNegativeCountSchema,
  participants: areaParticipantFigureSchema,
  aboveFloorPp: areaAboveFloorFigureSchema,
}).meta({ id: "AreaTileFigures" });

/**
 * 칸 하나다. 행·열은 `core`의 검토된 칸 배치가 소유하고(ADR 0127) web은 지역 목록이나 배치를 선언하지 않는다(AGENTS 6, PDR-0001).
 */
export const areaTileSchema = z.strictObject({
  area: eligibilityAreaSchema,
  row: tileIndexSchema,
  column: tileIndexSchema,
  figures: areaTileFiguresSchema,
}).meta({ id: "AreaTile" });

/**
 * 시도 하나의 시군구 칸 지도다. `sido`는 그 시도 `전체` 코드이고 `whole`은 그 코드(화면 `시도 전체를 연 공고`)의 숫자로 칸 밖에 따로 둔다.
 * `tiles`는 배치가 있는 시군구 코드뿐이다 — 배치 없는 코드는 지도에서 빠지고 `unplaced`에 남는다(사라지지 않게).
 */
export const areaTileGridSchema = z.strictObject({
  sido: eligibilityAreaSchema,
  whole: areaTileFiguresSchema,
  tiles: z.array(areaTileSchema).max(AREA_TILE_GRID_MAX * AREA_TILE_GRID_MAX),
}).meta({ id: "AreaTileGrid" });

/**
 * 공고 지도 칸 지도다. 공개 낙찰 사실이라 계정과 무관하게 같은 답이다 — 내 지역 표시는 web이 `me` 응답의 지역 id로 칠한다.
 *
 * - `sidos`: 전국 시도 칸이다. 칸의 `area`는 시도 `전체` 코드이고 숫자는 시도 안 어느 코드든 포함한 낙찰 공고를 한 번씩 센다.
 * - `grids`: 시도마다 시군구 칸 지도다.
 * - `unplaced`: 칸 배치가 없는 코드(옛 `광주/전체`·`전남/전체`처럼)의 숫자다. 지도 밖 목록에 남긴다.
 * - `period`는 활성 build 기준 시각의 KST 날짜까지 거슬러 30일(양끝 포함)이다. 활성 build가 없으면 null이고 숫자는 모두 0이다.
 * - 근거(AGENTS 7): 읽은 참가제한지역 mart build 계보, 셈 규칙 판, 기간 안 낙찰 공고 수(`sampleCount`, 한 공고를 한 번).
 */
export const areaTileMapV1ResponseSchema = z.strictObject({
  sidos: z.array(areaTileSchema).max(32),
  grids: z.array(areaTileGridSchema).max(32),
  unplaced: z.array(z.strictObject({ area: eligibilityAreaSchema, figures: areaTileFiguresSchema })).max(maxEligibilityAreaSelection),
  period: z.strictObject({ fromKst: kstDateTextSchema, throughKst: kstDateTextSchema }).nullable(),
  meta: z.strictObject({
    lineage: martBuildLineageSchema,
    calculationVersion: z.string().min(1).max(32),
    sampleCount: nonNegativeCountSchema,
  }),
}).meta({ id: "AreaTileMapV1Response" });

export type AreaTileFigures = z.infer<typeof areaTileFiguresSchema>;
export type AreaTile = z.infer<typeof areaTileSchema>;
export type AreaTileGrid = z.infer<typeof areaTileGridSchema>;
export type AreaTileMapV1Response = z.infer<typeof areaTileMapV1ResponseSchema>;
