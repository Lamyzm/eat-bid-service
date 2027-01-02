/** @module 책임: 업체 하나의 통화 재료 읽기와 통화 시작, 나가기, 결과 남기기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0158). */
import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmCallV1Operations,
  type OperatorCallRecordOutcome,
  type OperatorCallSheetV1Response,
  type OperatorCallStartOutcome,
  type OperatorRecommendableBidsQuery,
  type OperatorSeatConfirmation,
  type RecordOperatorCallResultCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ReadCallFirms } from "../../application/read-call-firms";
import { RunFirmCall } from "../../application/run-firm-call";
import { runFirmCall } from "./firm-call-problems";
import { recordInputOf, startOutcomeWire, toCallSheetResponse } from "./operator-firm-call.presenter";

const sheet = operatorFirmCallV1Operations.getOperatorCallSheet;
const start = operatorFirmCallV1Operations.startOperatorCall;
const leave = operatorFirmCallV1Operations.leaveOperatorCall;
const record = operatorFirmCallV1Operations.recordOperatorCallResult;

/** 운영자 전용이다. 전화번호와 통화 메모가 오가므로 클래스 전체에 guard를 둔다. 통화한 사람은 guard가 해소한 principal이고 요청이 고를 수 없다. */
@UseGuards(OperatorGuard)
@Controller({ path: sheet.controllerPath, version: sheet.version ?? VERSION_NEUTRAL })
export class OperatorFirmCallController {
  constructor(
    private readonly firms: ReadCallFirms,
    private readonly calls: RunFirmCall,
    private readonly runner: EffectRunner,
  ) {}

  @Get(sheet.handlerPath)
  @ApiOperation({ operationId: sheet.operationId, summary: sheet.summary })
  @ApiResponse({ status: 200, description: sheet.successResponses[200].description })
  @ApiResponse({ status: 400, description: sheet.problemResponses[400].description })
  @ApiResponse({ status: 401, description: sheet.problemResponses[401].description })
  @ApiResponse({ status: 403, description: sheet.problemResponses[403].description })
  @ApiResponse({ status: 404, description: sheet.problemResponses[404].description })
  @ApiResponse({ status: 500, description: sheet.problemResponses[500].description })
  @ApiResponse({ status: 503, description: sheet.problemResponses[503].description })
  @ResponseSchema(sheet.successResponses[200].schema)
  async readSheet(
    @Param("supplierPartyId", new StandardSchemaPipe(sheet.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(sheet.querySchema)) query: OperatorRecommendableBidsQuery,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallSheetV1Response> {
    return toCallSheetResponse(
      await runFirmCall(this.runner, this.firms.sheet(BigInt(rawId))),
      principal.principalId,
      { recommendableBids: query.include === "recommendable-bids" },
    );
  }

  @Post(start.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: start.operationId, summary: start.summary })
  @ApiResponse({ status: 200, description: start.successResponses[200].description })
  @ApiResponse({ status: 400, description: start.problemResponses[400].description })
  @ApiResponse({ status: 401, description: start.problemResponses[401].description })
  @ApiResponse({ status: 403, description: start.problemResponses[403].description })
  @ApiResponse({ status: 404, description: start.problemResponses[404].description })
  @ApiResponse({ status: 500, description: start.problemResponses[500].description })
  @ApiResponse({ status: 503, description: start.problemResponses[503].description })
  @ResponseSchema(start.successResponses[200].schema)
  async startCall(
    @Param("supplierPartyId", new StandardSchemaPipe(start.pathSchema.shape.supplierPartyId)) rawId: string,
    @Body(new StandardSchemaPipe(start.bodySchema)) body: OperatorSeatConfirmation,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallStartOutcome> {
    return startOutcomeWire(await runFirmCall(this.runner, this.calls.start({ supplierPartyId: BigInt(rawId), principalId: principal.principalId, ...body })));
  }

  @Post(leave.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: leave.operationId, summary: leave.summary })
  @ApiResponse({ status: 200, description: leave.successResponses[200].description })
  @ApiResponse({ status: 400, description: leave.problemResponses[400].description })
  @ApiResponse({ status: 401, description: leave.problemResponses[401].description })
  @ApiResponse({ status: 403, description: leave.problemResponses[403].description })
  @ApiResponse({ status: 404, description: leave.problemResponses[404].description })
  @ApiResponse({ status: 500, description: leave.problemResponses[500].description })
  @ApiResponse({ status: 503, description: leave.problemResponses[503].description })
  @ResponseSchema(leave.successResponses[200].schema)
  async leaveCall(
    @Param("callId", new StandardSchemaPipe(leave.pathSchema.shape.callId)) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<{ kind: "left" }> {
    await runFirmCall(this.runner, this.calls.leave({ callId: BigInt(rawId), principalId: principal.principalId }));
    return { kind: "left" };
  }

  @Put(record.handlerPath)
  @ApiOperation({ operationId: record.operationId, summary: record.summary })
  @ApiResponse({ status: 200, description: record.successResponses[200].description })
  @ApiResponse({ status: 400, description: record.problemResponses[400].description })
  @ApiResponse({ status: 401, description: record.problemResponses[401].description })
  @ApiResponse({ status: 403, description: record.problemResponses[403].description })
  @ApiResponse({ status: 404, description: record.problemResponses[404].description })
  @ApiResponse({ status: 500, description: record.problemResponses[500].description })
  @ApiResponse({ status: 503, description: record.problemResponses[503].description })
  @ResponseSchema(record.successResponses[200].schema)
  async recordResult(
    @Param("callId", new StandardSchemaPipe(record.pathSchema.shape.callId)) rawId: string,
    @Body(new StandardSchemaPipe(record.bodySchema)) body: RecordOperatorCallResultCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallRecordOutcome> {
    return runFirmCall(this.runner, this.calls.record({ callId: BigInt(rawId), principalId: principal.principalId, ...recordInputOf(body) }));
  }
}
