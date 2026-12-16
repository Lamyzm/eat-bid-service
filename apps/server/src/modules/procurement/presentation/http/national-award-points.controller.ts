/** @module 책임: 전국 낙찰 옅은 점 operation의 로그인 인가·query 변환·응답과 application 실패(의존성 503)를 HTTP로 잇는다. */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  nationalAwardPointsV1Operations,
  type NationalAwardPointsQuery,
  type NationalAwardPointsV1Response,
} from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { ListNationalAwardPoints } from "../../application/national-award-points";
import { toNationalAwardPointsResponse } from "./national-award-points.presenter";

const operation = nationalAwardPointsV1Operations.listNationalAwardPoints;

/**
 * 공개 낙찰 사실이라 로그인만 묻는다(지역 점과 같은 경계). 고객 배정·eatbid 값은 싣지 않는다. class에 guard를 붙여 새 handler가 decorator를
 * 빠뜨려 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class NationalAwardPointsController {
  constructor(private readonly listPoints: ListNationalAwardPoints, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async list(@Query(new StandardSchemaPipe(operation.querySchema)) query: NationalAwardPointsQuery): Promise<NationalAwardPointsV1Response> {
    try {
      return toNationalAwardPointsResponse(await this.runner.run(this.listPoints.execute({
        period: query.period,
        // 계약이 양의 십진 정수 글만 받았다. 같은 지역을 두 번 보내도 `any(…)`라 회차가 두 번 세지 않는다.
        areaCodeValueIds: query.area === undefined ? null : query.area.map((id) => BigInt(id)),
        items: query.items ?? null,
        itemUnrestricted: query.itemUnrestricted ?? null,
        monthly: query.include?.includes("monthly") ?? false,
      })));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
