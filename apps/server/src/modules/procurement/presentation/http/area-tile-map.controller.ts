/** @module 책임: 공고 지도 칸 지도 operation(`getAreaTileMap`)의 인가·응답과 application 실패(의존성 503)를 HTTP로 잇는다. */
import { Controller, Get, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { areaTileMapV1Operations, type AreaTileMapV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { AreaTileMap } from "../../application/area-tile-map";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toAreaTileMapResponse } from "./area-tile-map.presenter";

const tileMap = areaTileMapV1Operations.getAreaTileMap;

/**
 * 공개 낙찰 사실이라 로그인만 묻는다(심화 분석 지역 숫자와 같은 경계, ADR 0028·0113). class에 guard를 붙여 새 handler가 decorator를
 * 빠뜨려 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: tileMap.controllerPath, version: tileMap.version ?? VERSION_NEUTRAL })
export class AreaTileMapController {
  constructor(private readonly tileMap: AreaTileMap, private readonly runner: EffectRunner) {}

  @Get(tileMap.handlerPath)
  @ApiOperation({ operationId: tileMap.operationId, summary: tileMap.summary })
  @ApiResponse({ status: 200, description: tileMap.successResponses[200].description })
  @ApiResponse({ status: 401, description: tileMap.problemResponses[401].description })
  @ApiResponse({ status: 500, description: tileMap.problemResponses[500].description })
  @ApiResponse({ status: 503, description: tileMap.problemResponses[503].description })
  @ResponseSchema(tileMap.successResponses[200].schema)
  async read(): Promise<AreaTileMapV1Response> {
    try {
      return toAreaTileMapResponse(await this.runner.run(this.tileMap.read()));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
