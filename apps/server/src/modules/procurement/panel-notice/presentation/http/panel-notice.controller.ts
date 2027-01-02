/** @module 책임: 패널 공고 기록(`getMyPanelNotice`)의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다(#1389). */
import { Controller, ForbiddenException, Get, Param, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myPanelNoticeV1Operations, type MyPanelNoticeQuery, type MyPanelNoticeV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { GetMyPanelNotice } from "../../application/get-my-panel-notice";
import { toMyPanelNoticeResponse } from "./panel-notice.presenter";

const operation = myPanelNoticeV1Operations.getMyPanelNotice;

@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class PanelNoticeController {
  constructor(private readonly getMyPanelNotice: GetMyPanelNotice, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async find(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(operation.pathSchema.shape.businessId)) businessId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: MyPanelNoticeQuery,
  ): Promise<MyPanelNoticeV1Response> {
    try {
      return toMyPanelNoticeResponse(await this.runner.run(this.getMyPanelNotice.execute({
        workspaceId: principal.workspace.workspaceId,
        registeredBusinessId: BigInt(businessId),
        bidNo: query.bidNo,
        include: {
          withoutPass: query.include?.includes("without-pass") === true,
          myBusinesses: query.include?.includes("my-businesses") === true,
          recentYear: query.include?.includes("recent-year") === true,
          recentYearComparedWon: query.include?.includes("recent-year-compared-won") === true,
          itemLabel: query.include?.includes("item-label") === true,
        },
      })));
    } catch (error) {
      // 남의 사업장은 403이다. 있는지 없는지를 404로 가르면 남의 사업장 id가 있는지 알아낼 길이 된다.
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
