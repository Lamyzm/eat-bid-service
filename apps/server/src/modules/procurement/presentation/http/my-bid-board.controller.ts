/**
 * @module 책임: 오늘 투찰 operation의 세션 인가·업체 둘러보기의 운영자 인가·입력·응답과 application 실패를 HTTP 상태로 연결한다.
 */
import {
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myBidBoardV1Operations, type MyBidBoardQuery, type MyBidBoardV1Response } from "@eatbid/contracts";

import { AUTH_TOKENS } from "../../../../platform/auth/auth.tokens";
import type { OperatorGrantReader } from "../../../../platform/auth/operator-grant-reader";
import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyBidBoard } from "../../application/get-my-bid-board";
import { OperatorFirmNotFound } from "../../application/operator-firms";
import { toMyBidBoardResponse } from "./my-bid-board.presenter";

const operation = myBidBoardV1Operations.getMyBidBoard;

/**
 * 금액의 권한은 운영자 권한이 아니라 공고 배정이다(ADR 0071 결정 9). 그래서 class guard는 app 계정(principal)까지만 묻고, 금액은
 * use case가 줄마다 배정을 확인해 맡은 줄에만 싣는다. 운영자 권한은 운영자 화면에만 남는다.
 *
 * 둘러보기(`firm`, #251)는 남의 업체 시장을 펼치는 query라 운영자 인가를 따로 받는다. 업체를 읽기 전에 막아야 운영자가 아닌 요청이
 * 업체 유무를 404로 알아내지 못한다. 권한 조회 장애는 "권한 없음"으로 뭉개지 않고 503이다(OperatorGuard와 같은 이유).
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyBidBoardController {
  constructor(
    private readonly getMyBidBoard: GetMyBidBoard,
    private readonly runner: EffectRunner,
    @Inject(AUTH_TOKENS.operatorGrantReader) private readonly grants: OperatorGrantReader,
  ) {}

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
    @Query(new StandardSchemaPipe(operation.querySchema)) query: MyBidBoardQuery,
  ): Promise<MyBidBoardV1Response> {
    if (query.firm !== undefined) await this.requireOperator(principal);
    try {
      return toMyBidBoardResponse(await this.runner.run(this.getMyBidBoard.execute({
        principal,
        itemAtoms: query.items ?? null,
        includeUnknownItem: query.itemUnknown !== undefined,
        includeMorningHabit: query.include?.includes("morning-habit") ?? false,
        includeLearnedPick: query.include?.includes("learned-pick") ?? false,
        includeAmountAccess: query.include?.includes("amount-access") ?? false,
        includeBusinessValues: query.include?.includes("business-values") ?? false,
        firm: query.firm === undefined ? null : BigInt(query.firm),
        areaBasis: query.areaBasis ?? "preference",
      })));
    } catch (error) {
      if (error instanceof OperatorFirmNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }

  private async requireOperator(principal: ResolvedPrincipal): Promise<void> {
    let granted: boolean;
    try {
      granted = await this.grants.hasActiveGrant(principal.principalId);
    } catch (error) {
      throw new ServiceUnavailableException(undefined, { cause: error });
    }
    if (!granted) throw new ForbiddenException();
  }
}
