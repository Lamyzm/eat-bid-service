/**
 * @module 책임: 낙찰 업체 순위 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다(#1242).
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myWinnerRankingV1Operations, type MyWinnerRankingQuery, type MyWinnerRankingV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { DisconnectSignal } from "../../../../platform/http/disconnect-signal";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyWinnerRanking } from "../../application/get-my-winner-ranking";
import { kstMonth } from "../../domain/kst-month";
import { toMyWinnerRankingResponse } from "./my-winner-ranking.presenter";

const ranking = myWinnerRankingV1Operations.getMyWinnerRanking;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 낙찰 업체와 그 실명은 지난 공고의 공개 사실이라 이용권과 상관없다(PDR-0027). 그래서 guard는 app 계정까지만 묻는다. 다른 계정의 고객인지는
 * 응답에 없다(PDR-0020 결정 2).
 */
@UseGuards(PrincipalGuard)
@Controller({ path: ranking.controllerPath, version: ranking.version ?? VERSION_NEUTRAL })
export class MyWinnerRankingController {
  constructor(
    private readonly getRanking: GetMyWinnerRanking,
    private readonly runner: EffectRunner,
  ) {}

  @Get(ranking.handlerPath)
  @ApiOperation({ operationId: ranking.operationId, summary: ranking.summary })
  @ApiResponse({ status: 200, description: ranking.successResponses[200].description })
  @ApiResponse({ status: 400, description: ranking.problemResponses[400].description })
  @ApiResponse({ status: 401, description: ranking.problemResponses[401].description })
  @ApiResponse({ status: 403, description: ranking.problemResponses[403].description })
  @ApiResponse({ status: 500, description: ranking.problemResponses[500].description })
  @ApiResponse({ status: 503, description: ranking.problemResponses[503].description })
  @ResponseSchema(ranking.successResponses[200].schema)
  async ranking(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(ranking.querySchema)) query: MyWinnerRankingQuery,
    @DisconnectSignal() signal: AbortSignal,
  ): Promise<MyWinnerRankingV1Response> {
    try {
      return toMyWinnerRankingResponse(await this.runner.run(this.getRanking.execute({
        workspaceId: principal.workspace.workspaceId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
        // 달은 계약이 `YYYY-MM`과 시간순을 이미 검증했다. 기록 밖 달을 기록 구간 안으로 바꾸는 일은 use case가 한다.
        range: {
          fromMonth: query.fromMonth === undefined ? null : kstMonth(query.fromMonth),
          throughMonth: query.throughMonth === undefined ? null : kstMonth(query.throughMonth),
        },
        includeCumulative: query.include?.includes("cumulative") ?? false,
        winnerId: query.winnerId === undefined ? null : BigInt(query.winnerId),
      }), { signal }), {
        collected: query.include?.includes("collected") === true,
        withTitle: query.include?.includes("title") === true,
      });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
