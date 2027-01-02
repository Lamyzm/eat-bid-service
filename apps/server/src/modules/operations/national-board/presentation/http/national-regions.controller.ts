/** @module 책임: 오늘 전국 소식의 공고지역별 건수 HTTP 계약(`getIntakeRegionCounts`)을 로그인 인가·use case·공개 응답과 실패(503)로 잇는다(#1182). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { intakeRegionsV1Operations, type IntakeRegionsQuery, type IntakeRegionsV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { NationalBoardUnavailable } from "../../application/national-day";
import { ReadNationalRegionCounts } from "../../application/read-region-counts";
import { toIntakeRegionsResponse } from "./national-board.presenter";

const operation = intakeRegionsV1Operations.getIntakeRegionCounts;

/** 계정과 무관한 공개 사실이라 이용권을 묻지 않는다. 오늘 수집과 같은 `provider_session` 요구 수준이다(ADR 0032). */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class NationalRegionsController {
  constructor(private readonly regions: ReadNationalRegionCounts, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(@Query(new StandardSchemaPipe(operation.querySchema)) query: IntakeRegionsQuery): Promise<IntakeRegionsV1Response> {
    try {
      return toIntakeRegionsResponse(await this.runner.run(this.regions.execute()), {
        collected: query.include?.includes("collected") === true,
        foldedSidos: query.include?.includes("folded-sidos") === true,
      });
    } catch (error) {
      if (error instanceof NationalBoardUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
