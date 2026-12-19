/** @module 책임: 공고 지도 칸 지도 use case 결과를 공개 V1 응답(`AreaTileMapV1Response`)으로 옮기는 순수 presenter다. */
import type { AreaTile, AreaTileFigures, AreaTileMapV1Response } from "@eatbid/contracts";

import { codeReferenceWire, martBuildLineageWire } from "../../../../platform/http/wire";
import type { AreaTileFiguresResult, AreaTileMapResult, AreaTileResult } from "../../application/area-tile-map";
import { aboveFloorWire, participantsWire } from "./area-market.presenter";

function figuresWire(figures: AreaTileFiguresResult): AreaTileFigures {
  return {
    awardedCount: figures.awardedCount,
    participants: participantsWire(figures.participants),
    aboveFloorPp: aboveFloorWire(figures.aboveFloorPp),
  };
}

function tileWire(tile: AreaTileResult): AreaTile {
  return { area: codeReferenceWire(tile.area), row: tile.row, column: tile.column, figures: figuresWire(tile.figures) };
}

export function toAreaTileMapResponse(result: AreaTileMapResult): AreaTileMapV1Response {
  return {
    sidos: result.sidos.map(tileWire),
    grids: result.grids.map((grid) => ({ sido: codeReferenceWire(grid.sido), whole: figuresWire(grid.whole), tiles: grid.tiles.map(tileWire) })),
    unplaced: result.unplaced.map((entry) => ({ area: codeReferenceWire(entry.area), figures: figuresWire(entry.figures) })),
    period: result.period === null ? null : { fromKst: result.period.fromKst, throughKst: result.period.throughKst },
    meta: {
      lineage: martBuildLineageWire(result.meta.lineage),
      calculationVersion: result.meta.calculationVersion,
      sampleCount: result.meta.sampleCount,
    },
  };
}
