/** @module 책임: 추천 투찰가 operation의 세션 인가·입력·응답과 배정 거절·application 실패를 HTTP 상태로 연결한다. */
import { BadRequestException, Controller, ForbiddenException, Get, NotFoundException, Param, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { auctionV1Operations, type AuctionBidPositionQuery, type AuctionBidPositionV1Response } from "@eatbid/contracts";
import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AuctionAmountWithheld } from "../../application/failures";
import { AuctionDependencyUnavailable, AuctionNotFound } from "../../application/find-auction";
import { FindAuctionBidPosition } from "../../application/find-auction-bid-position";
import { auctionId } from "../../domain/auction-id";
import { toAuctionBidPositionResponse } from "./auction-bid-position.presenter";

const operation = auctionV1Operations.bidPosition;

/**
 * 추천 투찰가는 그 공고를 맡은 시장 자리의 워크스페이스만 본다(ADR 0071 결정 9). guard는 app 계정(principal)까지만 묻고, 금액의 권한은
 * use case의 배정 확인이 정한다 — 운영자 권한으로 열면 자리 없는 운영자 워크스페이스가 같은 공고를 맡은 곳과 같은 금액을 본다.
 * 공고 controller와 나눈 이유는 guard가 다르기 때문이다 — 같은 class에 두면 class 단위 guard를 handler마다 바꿔 달아야 하고,
 * 하나를 빠뜨리면 그 handler가 조용히 넓게 열린다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class AuctionBidPositionController {
  constructor(private readonly findBidPosition: FindAuctionBidPosition, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async find(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("auctionId", new StandardSchemaPipe(operation.pathSchema.shape.auctionId)) rawId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: AuctionBidPositionQuery,
  ): Promise<AuctionBidPositionV1Response> {
    let id: bigint;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      id = BigInt(rawId);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      // 내 시장 맞춤 금액은 요청자 워크스페이스의 등록 사업자로 시장을 정하고, 배정도 그 워크스페이스로 확인한다.
      return toAuctionBidPositionResponse(await this.runner.run(this.findBidPosition.execute({
        auctionId: auctionId(id),
        workspaceId: principal.workspace.workspaceId,
        includeMorningHabit: query.include === "morning-habit",
      })));
    } catch (error) {
      if (error instanceof AuctionNotFound) throw new NotFoundException({ code: "AUCTION_NOT_FOUND" });
      // 까닭(자리 없음·다른 곳이 맡음 등)은 공개 응답에 싣지 않는다. 응답 모양을 바꾸면 옛 web이 오류 본문을 거부한다.
      if (error instanceof AuctionAmountWithheld) throw new ForbiddenException(undefined, { cause: error });
      if (error instanceof AuctionDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
