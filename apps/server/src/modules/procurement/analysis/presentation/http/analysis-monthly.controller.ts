/** @module 책임: 분석 달마다 값 HTTP 계약(`findAnalysisMonthly`)을 application Effect와 공개 응답·실패 번역으로 연결한다. */
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { analysisV1Operations, type AnalysisMonthlyV1Response } from "@eatbid/contracts";
import type { z } from "zod";
import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { AnalysisRegionNotFound } from "../../../application/analysis-axes";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import { FindAnalysisMonthly, type FindAnalysisMonthlyInput } from "../../application/find-analysis-monthly";
import { analysisConditionInputOf } from "./analysis-condition-input";
import { toAnalysisMonthlyResponse } from "./analysis-monthly.presenter";

const operation = analysisV1Operations.findMonthly;
type MonthlyQuery = z.output<typeof operation.querySchema>;

/** 분석은 로그인해야 열린다. 다른 분석 조회와 같은 게이트를 class에 붙여, handler를 더할 때 빠뜨려도 공개되지 않게 한다. */
@UseGuards(ProviderSessionGuard)
@Controller({
  path: operation.controllerPath,
  version: operation.version ?? VERSION_NEUTRAL,
})
export class AnalysisMonthlyController {
  constructor(
    private readonly findMonthly: FindAnalysisMonthly,
    private readonly effectRunner: EffectRunner,
  ) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async findMonthlyHandler(
    @Query(new StandardSchemaPipe(operation.querySchema)) query: MonthlyQuery,
  ): Promise<AnalysisMonthlyV1Response> {
    let input: FindAnalysisMonthlyInput;
    try {
      // 조건은 분포와 같은 변환을 쓴다. 같은 변환이어야 분포의 N건과 달마다 건수의 합이 같은 집합을 센다.
      input = { ...analysisConditionInputOf(query), rateBasis: query.rateBasis ?? "assessment" };
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toAnalysisMonthlyResponse(await this.effectRunner.run(this.findMonthly.execute(input)));
    } catch (error) {
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      // 지역 코드값은 자원별 404 allowlist에 없다. 없는 지역은 일반 NOT_FOUND로 닫는다(다른 분석 조회와 같다).
      if (error instanceof AnalysisRegionNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
