/** @module 책임: 운영자 계정 자리 조회·더하기·빼기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0116 결정 1·2). */
import { Body, Controller, Get, HttpCode, Param, Post, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorAccountPassV1Operations,
  type AccountPassSeatCommandResult,
  type AddAccountPassSeatCommand,
  type OperatorAccountPassSeatsV1Response,
  type RemoveAccountPassSeatCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AdministerAccountPassSeats } from "../../application/administer-account-pass-seats";
import { identifier, seatTarget, translate } from "./operator-account-pass.controller";
import { toAccountPassSeatCommandResult, toOperatorAccountPassSeatsResponse } from "./operator-account-pass.presenter";

const read = operatorAccountPassV1Operations.getOperatorAccountPassSeats;
const add = operatorAccountPassV1Operations.addAccountPassSeat;
const remove = operatorAccountPassV1Operations.removeAccountPassSeat;

/** 운영자 전용이다(ADR 0089 결정 9). 변경 기록의 처리자는 guard가 해소한 principal이다 — 요청 body로 받지 않는다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorAccountPassSeatController {
  constructor(private readonly administer: AdministerAccountPassSeats, private readonly runner: EffectRunner) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readSeats(
    @Param("workspaceId", new StandardSchemaPipe(read.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorAccountPassSeatsV1Response> {
    try {
      return toOperatorAccountPassSeatsResponse(await this.runner.run(this.administer.read(identifier(rawId))));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(add.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: add.operationId, summary: add.summary })
  @ApiResponse({ status: 200, description: add.successResponses[200].description })
  @ApiResponse({ status: 400, description: add.problemResponses[400].description })
  @ApiResponse({ status: 401, description: add.problemResponses[401].description })
  @ApiResponse({ status: 403, description: add.problemResponses[403].description })
  @ApiResponse({ status: 404, description: add.problemResponses[404].description })
  @ApiResponse({ status: 500, description: add.problemResponses[500].description })
  @ApiResponse({ status: 503, description: add.problemResponses[503].description })
  @ResponseSchema(add.successResponses[200].schema)
  async addSeat(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(add.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(add.bodySchema)) body: AddAccountPassSeatCommand,
  ): Promise<AccountPassSeatCommandResult> {
    try {
      return toAccountPassSeatCommandResult(await this.runner.run(this.administer.add({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        seat: seatTarget(body.seat),
        memo: body.memo ?? null,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(remove.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: remove.operationId, summary: remove.summary })
  @ApiResponse({ status: 200, description: remove.successResponses[200].description })
  @ApiResponse({ status: 400, description: remove.problemResponses[400].description })
  @ApiResponse({ status: 401, description: remove.problemResponses[401].description })
  @ApiResponse({ status: 403, description: remove.problemResponses[403].description })
  @ApiResponse({ status: 404, description: remove.problemResponses[404].description })
  @ApiResponse({ status: 500, description: remove.problemResponses[500].description })
  @ApiResponse({ status: 503, description: remove.problemResponses[503].description })
  @ResponseSchema(remove.successResponses[200].schema)
  async removeSeat(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(remove.pathSchema.shape.workspaceId)) rawId: string,
    @Param("marketSeatId", new StandardSchemaPipe(remove.pathSchema.shape.marketSeatId)) rawSeatId: string,
    @Body(new StandardSchemaPipe(remove.bodySchema)) body: RemoveAccountPassSeatCommand,
  ): Promise<AccountPassSeatCommandResult> {
    try {
      return toAccountPassSeatCommandResult(await this.runner.run(this.administer.remove({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        marketSeatId: identifier(rawSeatId),
        reason: body.reason,
        memo: body.memo ?? null,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
