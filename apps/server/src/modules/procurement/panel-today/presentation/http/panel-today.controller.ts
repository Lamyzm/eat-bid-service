/** @module 책임: 확장 패널의 오늘 넣을 공고(`listMyPanelTodayNotices`)의 세션 인가·응답과 application 실패를 HTTP로 잇는다(#1556). */
import { Controller, Get, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myPanelTodayV1Operations, type MyPanelTodayV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { ListMyPanelToday } from "../../application/list-my-panel-today";
import { toMyPanelTodayResponse } from "./panel-today.presenter";

const operation = myPanelTodayV1Operations.listMyPanelTodayNotices;

/** 값을 싣지 않아 이용권을 묻지 않는다. 계정(principal)까지만 확인한다. */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class PanelTodayController {
  constructor(private readonly listToday: ListMyPanelToday, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async today(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<MyPanelTodayV1Response> {
    try {
      return toMyPanelTodayResponse(await this.runner.run(this.listToday.execute({ workspaceId: principal.workspace.workspaceId })));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
