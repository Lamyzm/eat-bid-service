/**
 * @module 책임: 지난 1년 넣은 공고 요약(`summarizeMyBidHistory`)의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로
 * 잇는다(#1325).
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myBidHistorySummaryV1Operations, type MyBidHistorySummaryQuery, type MyBidHistorySummaryV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { SummarizeMyBidHistory } from "../../application/summarize-my-bid-history";
import { toMyBidHistorySummaryResponse } from "./bid-history-summary.presenter";

const summarize = myBidHistorySummaryV1Operations.summarizeMyBidHistory;

@UseGuards(PrincipalGuard)
@Controller({ path: summarize.controllerPath, version: summarize.version ?? VERSION_NEUTRAL })
export class BidHistorySummaryController {
  constructor(
    private readonly history: SummarizeMyBidHistory,
    private readonly runner: EffectRunner,
  ) {}

  @Get(summarize.handlerPath)
  @ApiOperation({ operationId: summarize.operationId, summary: summarize.summary })
  @ApiResponse({ status: 200, description: summarize.successResponses[200].description })
  @ApiResponse({ status: 400, description: summarize.problemResponses[400].description })
  @ApiResponse({ status: 401, description: summarize.problemResponses[401].description })
  @ApiResponse({ status: 403, description: summarize.problemResponses[403].description })
  @ApiResponse({ status: 500, description: summarize.problemResponses[500].description })
  @ApiResponse({ status: 503, description: summarize.problemResponses[503].description })
  @ResponseSchema(summarize.successResponses[200].schema)
  async summarize(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(summarize.querySchema)) query: MyBidHistorySummaryQuery,
  ): Promise<MyBidHistorySummaryV1Response> {
    try {
      return toMyBidHistorySummaryResponse(await this.runner.run(this.history.execute({
        workspaceId: principal.workspace.workspaceId,
        businessIds: query.businessId?.map((id) => BigInt(id)) ?? null,
      })));
    } catch (error) {
      // 남의 사업장은 403이다. 있는지 없는지를 404로 가르면 남의 사업장 id가 있는지 알아낼 길이 된다.
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
