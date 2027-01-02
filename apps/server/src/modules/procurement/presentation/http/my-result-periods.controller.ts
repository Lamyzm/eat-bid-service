/**
 * @module 책임: 결과 화면 기간 집계 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다.
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myResultPeriodsV1Operations, type MyResultPeriodsQuery, type MyResultPeriodsV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { DisconnectSignal } from "../../../../platform/http/disconnect-signal";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyResultPeriods } from "../../application/get-my-result-periods";
import { kstMonth } from "../../domain/kst-month";
import { toMyResultPeriodsResponse } from "./my-result-periods.presenter";

const periods = myResultPeriodsV1Operations.getMyResultPeriods;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/** 숫자는 결과 장부처럼 이용권과 상관없는 지난 공고의 사실이라 guard는 app 계정까지만 묻는다. */
@UseGuards(PrincipalGuard)
@Controller({ path: periods.controllerPath, version: periods.version ?? VERSION_NEUTRAL })
export class MyResultPeriodsController {
  constructor(
    private readonly getPeriods: GetMyResultPeriods,
    private readonly runner: EffectRunner,
  ) {}

  @Get(periods.handlerPath)
  @ApiOperation({ operationId: periods.operationId, summary: periods.summary })
  @ApiResponse({ status: 200, description: periods.successResponses[200].description })
  @ApiResponse({ status: 400, description: periods.problemResponses[400].description })
  @ApiResponse({ status: 401, description: periods.problemResponses[401].description })
  @ApiResponse({ status: 403, description: periods.problemResponses[403].description })
  @ApiResponse({ status: 500, description: periods.problemResponses[500].description })
  @ApiResponse({ status: 503, description: periods.problemResponses[503].description })
  @ResponseSchema(periods.successResponses[200].schema)
  async periods(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(periods.querySchema)) query: MyResultPeriodsQuery,
    @DisconnectSignal() signal: AbortSignal,
  ): Promise<MyResultPeriodsV1Response> {
    try {
      return toMyResultPeriodsResponse(await this.runner.run(this.getPeriods.execute({
        workspaceId: principal.workspace.workspaceId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
        // 달은 계약이 `YYYY-MM`과 시간순을 이미 검증했다. 기록 밖 달을 기록 구간 안으로 바꾸는 일은 use case가 한다.
        range: {
          fromMonth: query.fromMonth === undefined ? null : kstMonth(query.fromMonth),
          throughMonth: query.throughMonth === undefined ? null : kstMonth(query.throughMonth),
        },
        daysOfMonth: query.daysOfMonth === undefined ? null : kstMonth(query.daysOfMonth),
        // 점의 방식 값이 점과 함께인지는 계약이 이미 검사했다.
        include: {
          wonAmount: query.include?.includes("won-amount") === true,
          nearMiss: query.include?.includes("near-miss") === true,
          points: query.include?.includes("points") === true,
          pointMethods: query.include?.includes("point-methods") === true,
          comparedWon: false,
        },
      }), { signal }));
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
