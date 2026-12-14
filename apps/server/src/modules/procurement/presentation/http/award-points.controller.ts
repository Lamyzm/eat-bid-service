/** @module 책임: 참가제한지역 낙찰 점 operation의 로그인 인가·입력 변환·응답과 application 실패(없는 지역 404·의존성 503)를 HTTP로 잇는다. */
import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { areaAwardPointsV1Operations, type AwardPointsQuery, type AwardPointsV1Response } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw } from "@eatbid/domain";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AwardPointsAreaNotFound, ListAreaAwardPoints } from "../../application/award-points";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toAwardPointsResponse } from "./award-points.presenter";

const operation = areaAwardPointsV1Operations.listAreaAwardPoints;

/**
 * 공개 낙찰 사실이라 로그인만 묻는다(하한선 자리·분석 조회와 같은 경계). 계정 몫(내 사업장 겹침)은 web이 다른 개인 operation으로 겹친다.
 * class에 guard를 붙여 새 handler가 decorator를 빠뜨려 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class AwardPointsController {
  constructor(private readonly listPoints: ListAreaAwardPoints, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async list(
    @Param("eligibilityAreaId", new StandardSchemaPipe(operation.pathSchema.shape.eligibilityAreaId)) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: AwardPointsQuery,
  ): Promise<AwardPointsV1Response> {
    try {
      return toAwardPointsResponse(await this.runner.run(this.listPoints.execute({
        eligibilityAreaId: BigInt(eligibilityAreaId),
        period: query.period,
        // 계약이 소수 셋째·둘째 자리를 강제했다. 여기서 실패하면 계약과 도메인이 갈라진 결함이다.
        floorRate: query.floorRate === undefined ? null : bidRate(canonicalDecimal(query.floorRate, 3)),
        baseAmountNear: query.baseAmountNear === undefined ? null : krw(canonicalDecimal(query.baseAmountNear, 2)),
        off: new Set(query.off ?? []),
      })));
    } catch (error) {
      if (error instanceof AwardPointsAreaNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
