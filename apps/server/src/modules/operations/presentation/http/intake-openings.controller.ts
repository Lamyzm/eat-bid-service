/** @module 책임: 전국 개찰 예정 수 HTTP 계약(`getIntakeOpenings`)을 로그인 인가·use case·공개 응답과 실패(원장 503)로 잇는다(#1243). */
import { Controller, Get, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { intakeOpeningsV1Operations, type IntakeOpeningsV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { IntakeOpeningsUnavailable, ReadIntakeOpenings } from "../../application/intake-openings";
import { toIntakeOpeningsResponse } from "./intake-openings.presenter";

const operation = intakeOpeningsV1Operations.getIntakeOpenings;

/**
 * 계정과 무관한 공개 사실이라 사업장이 없거나 이용권이 없는 계정도 읽는다. 오늘 수집과 같은 `provider_session` 요구 수준이다(ADR 0032). class에
 * guard를 붙이는 이유는 새 handler가 decorator를 빠뜨려 혼자 공개되는 일을 막기 위해서다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class IntakeOpeningsController {
  constructor(private readonly openings: ReadIntakeOpenings, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(): Promise<IntakeOpeningsV1Response> {
    try {
      return toIntakeOpeningsResponse(await this.runner.run(this.openings.execute()));
    } catch (error) {
      if (error instanceof IntakeOpeningsUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
