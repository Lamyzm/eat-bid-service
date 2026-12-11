/** @module 책임: 고객 준비 상태 조회 HTTP 계약(`getMyReadiness`)을 use case와 공개 응답으로 잇는다(ADR 0096 결정 1, #693). */
import { Controller, Get, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myReadinessV1Operations, type MyReadinessV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { GetMyReadiness } from "../../application/get-my-readiness";
import { ReadinessDependencyUnavailable } from "../../application/readiness-reader";
import { toMyReadinessResponse } from "./readiness.presenter";

const readReadiness = myReadinessV1Operations.getMyReadiness;

/**
 * 이용권 guard를 붙이지 않는다 — 이용권이 없는 고객이 준비 순서를 봐야 다음 할 일(입금 문의)을 안다(ADR 0096 결정 1).
 * 계정 초기화 전이면 `PrincipalGuard`가 403으로 막는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: readReadiness.controllerPath, version: readReadiness.version ?? VERSION_NEUTRAL })
export class MyReadinessController {
  constructor(
    private readonly getReadiness: GetMyReadiness,
    private readonly runner: EffectRunner,
  ) {}

  @Get(readReadiness.handlerPath)
  @ApiOperation({ operationId: readReadiness.operationId, summary: readReadiness.summary })
  @ApiResponse({ status: 200, description: readReadiness.successResponses[200].description })
  @ApiResponse({ status: 401, description: readReadiness.problemResponses[401].description })
  @ApiResponse({ status: 403, description: readReadiness.problemResponses[403].description })
  @ApiResponse({ status: 500, description: readReadiness.problemResponses[500].description })
  @ApiResponse({ status: 503, description: readReadiness.problemResponses[503].description })
  @ResponseSchema(readReadiness.successResponses[200].schema)
  async read(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<MyReadinessV1Response> {
    try {
      return toMyReadinessResponse(await this.runner.run(this.getReadiness.execute(principal)));
    } catch (error) {
      if (error instanceof ReadinessDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
