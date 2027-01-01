/**
 * @module 책임: 값 방식 집계 operation의 세션 인가·입력·응답과 application 실패(사라진 쪽 키 400·남의 사업장 403·의존성 503)를 HTTP로
 * 잇는다(#1241).
 */
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myValueMethodWinsV1Operations, type MyValueMethodWinsQuery, type MyValueMethodWinsV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { DisconnectSignal } from "../../../../platform/http/disconnect-signal";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyValueMethodWins, ValueMethodCursorUnknown } from "../../application/get-my-value-method-wins";
import { kstMonth } from "../../domain/kst-month";
import { toMyValueMethodWinsResponse } from "./my-value-method-wins.presenter";

const methodWins = myValueMethodWinsV1Operations.getMyValueMethodWins;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof ValueMethodCursorUnknown) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 지난 공고의 다시 계산한 값은 이용권과 상관없이 보인다(12-14·12-19 사장님 결정, PDR-0038 결정 4) — 이 집계는 이미 개찰한 공고만 담아 앞으로
 * 넣을 값을 싣지 않는다. 그래서 guard는 app 계정까지만 묻는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: methodWins.controllerPath, version: methodWins.version ?? VERSION_NEUTRAL })
export class MyValueMethodWinsController {
  constructor(
    private readonly getMethodWins: GetMyValueMethodWins,
    private readonly runner: EffectRunner,
  ) {}

  @Get(methodWins.handlerPath)
  @ApiOperation({ operationId: methodWins.operationId, summary: methodWins.summary })
  @ApiResponse({ status: 200, description: methodWins.successResponses[200].description })
  @ApiResponse({ status: 400, description: methodWins.problemResponses[400].description })
  @ApiResponse({ status: 401, description: methodWins.problemResponses[401].description })
  @ApiResponse({ status: 403, description: methodWins.problemResponses[403].description })
  @ApiResponse({ status: 500, description: methodWins.problemResponses[500].description })
  @ApiResponse({ status: 503, description: methodWins.problemResponses[503].description })
  @ResponseSchema(methodWins.successResponses[200].schema)
  async methodWins(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(methodWins.querySchema)) query: MyValueMethodWinsQuery,
    @DisconnectSignal() signal: AbortSignal,
  ): Promise<MyValueMethodWinsV1Response> {
    try {
      return toMyValueMethodWinsResponse(await this.runner.run(this.getMethodWins.execute({
        workspaceId: principal.workspace.workspaceId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
        // 달은 계약이 `YYYY-MM`과 시간순을 이미 검증했다. 기록 밖 달을 기록 구간 안으로 바꾸는 일은 use case가 한다.
        range: {
          fromMonth: query.fromMonth === undefined ? null : kstMonth(query.fromMonth),
          throughMonth: query.throughMonth === undefined ? null : kstMonth(query.throughMonth),
        },
        missedMethod: query.missedMethod ?? null,
        cursor: query.cursor === undefined ? null : BigInt(query.cursor),
        include: {
          businesses: query.include?.includes("businesses") === true,
          years: query.include?.includes("years") === true,
          selectedSource: query.include?.includes("selected-source") === true,
        },
      }), { signal }), { title: query.include?.includes("title") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
