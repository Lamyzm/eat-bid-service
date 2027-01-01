/**
 * @module 책임: 홈 집계 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다.
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myHomeV2Operations, type MyHomeQuery, type MyHomeV2Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { DisconnectSignal } from "../../../../platform/http/disconnect-signal";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyHome } from "../../application/get-my-home";
import { toMyHomeResponse } from "./my-home.presenter";

const home = myHomeV2Operations.getMyHome;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * guard는 app 계정까지만 묻는다. 홈은 앞으로 넣을 값(eatbid 값)을 싣지 않고, 지난 결과와 다시 계산한 값은 이용권과 상관없는 지난 공고의 사실이라
 * 이용권을 묻지 않는다(#1150). '확인함' 커서의 사람은 세션의 principal이다 — query에 사람·workspace 자리가 없다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: home.controllerPath, version: home.version ?? VERSION_NEUTRAL })
export class MyHomeController {
  constructor(
    private readonly getHome: GetMyHome,
    private readonly runner: EffectRunner,
  ) {}

  @Get(home.handlerPath)
  @ApiOperation({ operationId: home.operationId, summary: home.summary })
  @ApiResponse({ status: 200, description: home.successResponses[200].description })
  @ApiResponse({ status: 400, description: home.problemResponses[400].description })
  @ApiResponse({ status: 401, description: home.problemResponses[401].description })
  @ApiResponse({ status: 403, description: home.problemResponses[403].description })
  @ApiResponse({ status: 500, description: home.problemResponses[500].description })
  @ApiResponse({ status: 503, description: home.problemResponses[503].description })
  @ResponseSchema(home.successResponses[200].schema)
  async home(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(home.querySchema)) query: MyHomeQuery,
    @DisconnectSignal() signal: AbortSignal,
  ): Promise<MyHomeV2Response> {
    try {
      return toMyHomeResponse(await this.runner.run(this.getHome.execute({
        workspaceId: principal.workspace.workspaceId,
        principalId: principal.principalId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
        includeRegion: query.include?.includes("region") ?? false,
        includeClosingToday: query.include?.includes("closing-today") ?? false,
      }), { signal }), { collected: query.include?.includes("collected") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
