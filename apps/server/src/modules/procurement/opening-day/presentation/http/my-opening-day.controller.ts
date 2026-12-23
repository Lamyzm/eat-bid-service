/** @module 책임: 내 개찰 하루 HTTP 계약(`getMyOpeningDay`)을 app 계정 인가·입력·use case와 실패(달력에 없는 날 400, 원장 503)로 잇는다. */
import { BadRequestException, Controller, Get, Param, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myOpeningDayV1Operations, type MyOpeningDayV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { GetMyOpeningDay } from "../../application/get-my-opening-day";
import { OpeningDayNotOnCalendar } from "../../application/opening-day-window";
import { toMyOpeningDayResponse } from "./my-opening-day.presenter";

const operation = myOpeningDayV1Operations.getMyOpeningDay;

/** 다시 계산한 값은 지난 공고의 값이라 이용권을 묻지 않는다(ADR 0128 결정 6). 읽는 업체는 요청 계정의 활성 등록 사업장뿐이다. */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyOpeningDayController {
  constructor(private readonly getMyOpeningDay: GetMyOpeningDay, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("day", new StandardSchemaPipe(operation.pathSchema.shape.day)) day: string,
  ): Promise<MyOpeningDayV1Response> {
    try {
      return toMyOpeningDayResponse(await this.runner.run(this.getMyOpeningDay.execute({ workspaceId: principal.workspace.workspaceId, day })));
    } catch (error) {
      if (error instanceof OpeningDayNotOnCalendar) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
