/**
 * @module 책임: 공고 상세가 읽는 고른 사업장들의 방식별 지난 값 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를
 * HTTP로 잇는다.
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myAuctionModelValuesV1Operations,
  type MyAuctionModelValuesQuery,
  type MyAuctionModelValuesV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyAuctionModelValues } from "../../application/my-auction-model-values";
import { toMyAuctionModelValuesResponse } from "./my-auction-model-values.presenter";

const operation = myAuctionModelValuesV1Operations.getMyAuctionModelValues;

/** 남의 사업장이 하나라도 있으면 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 지난 회차의 값이라 이용권과 상관없이 싣는다(ADR 0128 결정 6). 그래서 guard는 app 계정까지만 묻고, 사업장 소유는 use case가 회차 사실 조회와
 * 같은 스냅샷에서 판정한다. 개인 응답 헤더(`private, no-store`)는 `me` resource 전체에 붙는 middleware가 guard보다 먼저 단다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyAuctionModelValuesController {
  constructor(private readonly getValues: GetMyAuctionModelValues, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async values(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: MyAuctionModelValuesQuery,
  ): Promise<MyAuctionModelValuesV1Response> {
    try {
      return toMyAuctionModelValuesResponse(await this.runner.run(this.getValues.execute({
        workspaceId: principal.workspace.workspaceId,
        query: {
          // id는 계약이 양의 10진 문자열로 이미 검증했다. 겹친 id는 처음 자리 하나로 접는다.
          registeredBusinessIds: [...new Set(query.businessId.map((id) => BigInt(id)))],
          auctionAttemptIds: [...new Set(query.auctionId.map((id) => BigInt(id)))],
          modelIds: query.modelId === undefined ? null : [...new Set(query.modelId)],
        },
      })), { replayOutcome: query.include?.includes("replay-outcome") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
