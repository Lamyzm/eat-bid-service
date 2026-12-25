/**
 * @module 책임: 공고 상세 오른쪽 칸 두 operation(열린 공고의 사업장별 값 칸 `getMyAuctionBidValues`, 개찰된 공고의 사업장별 결과
 * `getMyAuctionOutcome`)의 세션 인가·입력·응답과 application 실패(없는 공고 404·의존성 503)를 HTTP로 잇는다.
 */
import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myAuctionV1Operations,
  type MyAuctionBidValuesQuery,
  type MyAuctionBidValuesV1Response,
  type MyAuctionOutcomeQuery,
  type MyAuctionOutcomeV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { GetMyAuctionBidValues } from "../../application/auction-bid-values";
import { GetMyAuctionOutcome } from "../../application/auction-outcome";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { AuctionNotFound } from "../../application/find-auction";
import { toMyAuctionBidValuesResponse, toMyAuctionOutcomeResponse } from "./auction-detail.presenter";

const bidValues = myAuctionV1Operations.getMyAuctionBidValues;
const outcome = myAuctionV1Operations.getMyAuctionOutcome;

function httpFailure(error: unknown): unknown {
  if (error instanceof AuctionNotFound) return new NotFoundException({ code: "AUCTION_NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 두 칸은 계정의 사업장마다 값·결과를 싣는다. 이용권·자리 판정은 use case가 공고마다 하므로 guard는 app 계정까지만 묻는다 — 넣을 공고·결과
 * 장부와 같다. 같은 resource(`me/auctions/{auctionId}`)라 한 controller에 둔다: 두 class로 나누면 guard를 한쪽만 바꾸는 일이 생긴다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: bidValues.controllerPath, version: bidValues.version ?? VERSION_NEUTRAL })
export class AuctionDetailController {
  constructor(
    private readonly getBidValues: GetMyAuctionBidValues,
    private readonly getOutcome: GetMyAuctionOutcome,
    private readonly runner: EffectRunner,
  ) {}

  @Get(bidValues.handlerPath)
  @ApiOperation({ operationId: bidValues.operationId, summary: bidValues.summary })
  @ApiResponse({ status: 200, description: bidValues.successResponses[200].description })
  @ApiResponse({ status: 400, description: bidValues.problemResponses[400].description })
  @ApiResponse({ status: 401, description: bidValues.problemResponses[401].description })
  @ApiResponse({ status: 403, description: bidValues.problemResponses[403].description })
  @ApiResponse({ status: 500, description: bidValues.problemResponses[500].description })
  @ApiResponse({ status: 503, description: bidValues.problemResponses[503].description })
  @ResponseSchema(bidValues.successResponses[200].schema)
  async bidValues(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("auctionId", new StandardSchemaPipe(bidValues.pathSchema.shape.auctionId)) auctionId: string,
    @Query(new StandardSchemaPipe(bidValues.querySchema)) query: MyAuctionBidValuesQuery,
  ): Promise<MyAuctionBidValuesV1Response> {
    try {
      return toMyAuctionBidValuesResponse(await this.runner.run(this.getBidValues.execute({
        principal,
        auctionAttemptId: BigInt(auctionId),
        includeValueModels: query?.include?.includes("value-models") ?? false,
      })), query?.include?.includes("not-opened") ?? false);
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(outcome.handlerPath)
  @ApiOperation({ operationId: outcome.operationId, summary: outcome.summary })
  @ApiResponse({ status: 200, description: outcome.successResponses[200].description })
  @ApiResponse({ status: 400, description: outcome.problemResponses[400].description })
  @ApiResponse({ status: 401, description: outcome.problemResponses[401].description })
  @ApiResponse({ status: 403, description: outcome.problemResponses[403].description })
  @ApiResponse({ status: 404, description: outcome.problemResponses[404].description })
  @ApiResponse({ status: 500, description: outcome.problemResponses[500].description })
  @ApiResponse({ status: 503, description: outcome.problemResponses[503].description })
  @ResponseSchema(outcome.successResponses[200].schema)
  async outcome(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("auctionId", new StandardSchemaPipe(outcome.pathSchema.shape.auctionId)) auctionId: string,
    @Query(new StandardSchemaPipe(outcome.querySchema)) query: MyAuctionOutcomeQuery,
  ): Promise<MyAuctionOutcomeV1Response> {
    try {
      return toMyAuctionOutcomeResponse(await this.runner.run(this.getOutcome.execute({
        workspaceId: principal.workspace.workspaceId,
        auctionAttemptId: BigInt(auctionId),
        withBeforePass: query?.include?.includes("before-pass") ?? false,
        withBeforeOpening: query?.include?.includes("before-opening") ?? false,
      })), query?.include?.includes("not-received") ?? false);
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
