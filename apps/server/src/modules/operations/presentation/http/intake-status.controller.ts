/** @module 책임: 수집 표지 HTTP 계약(`getIntakeStatus`)을 로그인 인가·use case·공개 응답으로 잇는다(ADR 0121 결정 4). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { intakeV1Operations, type IntakeStatusQuery, type IntakeStatusV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { IntakeStatusUnavailable, ReadIntakeStatus } from "../../application/intake-status";
import { toIntakeStatusResponse } from "./intake-status.presenter";

const operation = intakeV1Operations.getIntakeStatus;

/**
 * 계정과 무관한 수집 사실이지만 판단 재료 화면과 같이 로그인 뒤에만 연다. class에 guard를 붙이는 이유는 새 handler가 decorator를
 * 빠뜨려 혼자 공개되는 일을 막기 위해서다. 요구 수준은 `provider_session`이라 app 계정 초기화 여부는 보지 않는다(ADR 0032).
 * 운영자 수집 관제와 원천은 같지만 공개 범위가 달라 controller를 나눈다 — 이쪽은 판정한 상태만 내고 원장 행은 내지 않는다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class IntakeStatusController {
  constructor(private readonly intake: ReadIntakeStatus, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(@Query(new StandardSchemaPipe(operation.querySchema)) query: IntakeStatusQuery): Promise<IntakeStatusV1Response> {
    try {
      // `○○까지 반영` 시각은 물은 요청에만 싣는다(time-and-value-contracts §7). 셈은 늘 같은 읽기에서 한다 — 색인 몇 번이라 싸다.
      return toIntakeStatusResponse(await this.runner.run(this.intake.execute()), { visibleThrough: query.include?.includes("visible-through") === true });
    } catch (error) {
      if (error instanceof IntakeStatusUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
