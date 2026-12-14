/**
 * @module 책임: 넣을 공고 조건 건수·바뀐 줄 두 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다.
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myBidBoardArrivalsV1Operations,
  myBidBoardFacetsV1Operations,
  type BidBoardConditionQuery,
  type MyBidBoardArrivalsQuery,
  type MyBidBoardArrivalsV1Response,
  type MyBidBoardFacetsV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { BidBoardBusinessNotOwned } from "../../application/bid-board-scope";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyBidBoardFacets } from "../../application/get-my-bid-board-facets";
import { ListMyBidBoardArrivals } from "../../application/list-my-bid-board-arrivals";
import { bidBoardConditionsOf } from "./bid-board-conditions";
import { toMyBidBoardArrivalsResponse, toMyBidBoardFacetsResponse } from "./bid-board-conditions.presenter";

const facets = myBidBoardFacetsV1Operations.getMyBidBoardFacets;
const arrivals = myBidBoardArrivalsV1Operations.listMyBidBoardArrivals;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof BidBoardBusinessNotOwned) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/** 두 operation 모두 계정 사업장의 지역 안만 읽으므로 app 계정(principal)까지만 묻는다. 금액은 싣지 않는다. */
@UseGuards(PrincipalGuard)
@Controller({ path: facets.controllerPath, version: facets.version ?? VERSION_NEUTRAL })
export class MyBidBoardConditionsController {
  constructor(
    private readonly getFacets: GetMyBidBoardFacets,
    private readonly listArrivals: ListMyBidBoardArrivals,
    private readonly runner: EffectRunner,
  ) {}

  @Get(facets.handlerPath)
  @ApiOperation({ operationId: facets.operationId, summary: facets.summary })
  @ApiResponse({ status: 200, description: facets.successResponses[200].description })
  @ApiResponse({ status: 400, description: facets.problemResponses[400].description })
  @ApiResponse({ status: 401, description: facets.problemResponses[401].description })
  @ApiResponse({ status: 403, description: facets.problemResponses[403].description })
  @ApiResponse({ status: 500, description: facets.problemResponses[500].description })
  @ApiResponse({ status: 503, description: facets.problemResponses[503].description })
  @ResponseSchema(facets.successResponses[200].schema)
  async facets(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(facets.querySchema)) query: BidBoardConditionQuery,
  ): Promise<MyBidBoardFacetsV1Response> {
    try {
      return toMyBidBoardFacetsResponse(await this.runner.run(this.getFacets.execute({ principal, conditions: bidBoardConditionsOf(query) })));
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(arrivals.handlerPath)
  @ApiOperation({ operationId: arrivals.operationId, summary: arrivals.summary })
  @ApiResponse({ status: 200, description: arrivals.successResponses[200].description })
  @ApiResponse({ status: 400, description: arrivals.problemResponses[400].description })
  @ApiResponse({ status: 401, description: arrivals.problemResponses[401].description })
  @ApiResponse({ status: 403, description: arrivals.problemResponses[403].description })
  @ApiResponse({ status: 500, description: arrivals.problemResponses[500].description })
  @ApiResponse({ status: 503, description: arrivals.problemResponses[503].description })
  @ResponseSchema(arrivals.successResponses[200].schema)
  async arrivals(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(arrivals.querySchema)) query: MyBidBoardArrivalsQuery,
  ): Promise<MyBidBoardArrivalsV1Response> {
    try {
      return toMyBidBoardArrivalsResponse(await this.runner.run(this.listArrivals.execute({
        principal,
        conditions: bidBoardConditionsOf(query),
        sinceBuildId: BigInt(query.sinceBuildId),
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
