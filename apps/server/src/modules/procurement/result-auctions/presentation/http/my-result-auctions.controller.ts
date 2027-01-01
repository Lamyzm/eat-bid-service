/**
 * @module 책임: 결과 공고 목록 operation의 세션 인가·입력·응답과 application 실패(사라진 쪽 키 400·남의 사업장 403·의존성 503)를 HTTP로
 * 잇는다(#1244).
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
import { myResultAuctionsV1Operations, type MyResultAuctionsQuery, type MyResultAuctionsV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { DisconnectSignal } from "../../../../../platform/http/disconnect-signal";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { kstMonth } from "../../../domain/kst-month";
import { ListMyResultAuctions, ResultAuctionCursorUnknown } from "../../application/list-my-result-auctions";
import { toMyResultAuctionsResponse } from "./my-result-auctions.presenter";

const list = myResultAuctionsV1Operations.listMyResultAuctions;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof ResultAuctionCursorUnknown) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 이 목록은 이미 개찰한 공고의 내 기록, 지난 공고의 eatbid 값, 명단의 낙찰 업체만 싣는다 — 지난 값은 이용권과 상관없이 보인다(12-14·12-19
 * 사장님 결정, PDR-0038 결정 4). 그래서 guard는 app 계정까지만 묻는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class MyResultAuctionsController {
  constructor(
    private readonly listAuctions: ListMyResultAuctions,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 400, description: list.problemResponses[400].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async list(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(list.querySchema)) query: MyResultAuctionsQuery,
    @DisconnectSignal() signal: AbortSignal,
  ): Promise<MyResultAuctionsV1Response> {
    try {
      return toMyResultAuctionsResponse(await this.runner.run(this.listAuctions.execute({
        workspaceId: principal.workspace.workspaceId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
        // 달은 계약이 `YYYY-MM`과 시간순을 이미 검증했다. 기록 밖 달을 기록 구간 안으로 바꾸는 일은 use case가 한다.
        range: {
          fromMonth: query.fromMonth === undefined ? null : kstMonth(query.fromMonth),
          throughMonth: query.throughMonth === undefined ? null : kstMonth(query.throughMonth),
        },
        result: query.result ?? null,
        // 비교 없는 방식과 결과 거름과 겹친 비교는 계약이 400으로 막았다. 방식을 빼면 그 달 업체마다 고른 방식이다.
        compare: query.compare === undefined ? null : { filter: query.compare, method: query.method ?? "selected" },
        search: query.q ?? null,
        cursor: query.cursor === undefined ? null : BigInt(query.cursor),
        ids: query.ids === undefined ? null : [...new Set(query.ids.map((value) => BigInt(value)))],
        withCounts: query.include?.includes("counts") === true,
      }), { signal }), { withTitle: query.include?.includes("title") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
