/** @module 책임: 연락할 업체 목록의 읽기, 담기, 빼기, 차례, 맡기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0158). */
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmCallV1Operations,
  type OperatorCallListAddOutcome,
  type OperatorCallListOrderCommand,
  type OperatorCallListOrderOutcome,
  type OperatorCallListQuery,
  type OperatorCallListRemoveOutcome,
  type OperatorCallListV1Response,
  type OperatorFirmHoldOutcome,
  type OperatorSeatConfirmation,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { EditCallList } from "../../application/edit-call-list";
import { ReadCallFirms } from "../../application/read-call-firms";
import { runFirmCall } from "./firm-call-problems";
import { addOutcomeWire, holdOutcomeWire, removeOutcomeWire, toCallListResponse } from "./operator-firm-call.presenter";

const read = operatorFirmCallV1Operations.getOperatorCallList;
const add = operatorFirmCallV1Operations.addOperatorCallListFirm;
const remove = operatorFirmCallV1Operations.removeOperatorCallListFirm;
const order = operatorFirmCallV1Operations.setOperatorCallListOrder;
const hold = operatorFirmCallV1Operations.holdOperatorFirm;

/** 운영자 전용이다. 다른 업체의 성적과 전화번호가 실리므로 클래스 전체에 guard를 둔다. 누가 했는지는 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorCallListController {
  constructor(
    private readonly firms: ReadCallFirms,
    private readonly list: EditCallList,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 400, description: read.problemResponses[400].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readList(
    @Query(new StandardSchemaPipe(read.querySchema)) query: OperatorCallListQuery,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallListV1Response> {
    return toCallListResponse(await runFirmCall(this.runner, this.firms.list()), principal.principalId, query.include === "last-contacted-on");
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
  async addFirm(
    @Param("supplierPartyId", new StandardSchemaPipe(add.pathSchema.shape.supplierPartyId)) rawId: string,
    @Body(new StandardSchemaPipe(add.bodySchema)) body: OperatorSeatConfirmation,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallListAddOutcome> {
    return addOutcomeWire(await runFirmCall(this.runner, this.list.add({ supplierPartyId: BigInt(rawId), principalId: principal.principalId, ...body })));
  }

  @Delete(remove.handlerPath)
  @ApiOperation({ operationId: remove.operationId, summary: remove.summary })
  @ApiResponse({ status: 200, description: remove.successResponses[200].description })
  @ApiResponse({ status: 400, description: remove.problemResponses[400].description })
  @ApiResponse({ status: 401, description: remove.problemResponses[401].description })
  @ApiResponse({ status: 403, description: remove.problemResponses[403].description })
  @ApiResponse({ status: 500, description: remove.problemResponses[500].description })
  @ApiResponse({ status: 503, description: remove.problemResponses[503].description })
  @ResponseSchema(remove.successResponses[200].schema)
  async removeFirm(
    @Param("supplierPartyId", new StandardSchemaPipe(remove.pathSchema.shape.supplierPartyId)) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallListRemoveOutcome> {
    return removeOutcomeWire(await runFirmCall(this.runner, this.list.remove({ supplierPartyId: BigInt(rawId), principalId: principal.principalId })));
  }

  @Put(order.handlerPath)
  @ApiOperation({ operationId: order.operationId, summary: order.summary })
  @ApiResponse({ status: 200, description: order.successResponses[200].description })
  @ApiResponse({ status: 400, description: order.problemResponses[400].description })
  @ApiResponse({ status: 401, description: order.problemResponses[401].description })
  @ApiResponse({ status: 403, description: order.problemResponses[403].description })
  @ApiResponse({ status: 500, description: order.problemResponses[500].description })
  @ApiResponse({ status: 503, description: order.problemResponses[503].description })
  @ResponseSchema(order.successResponses[200].schema)
  setOrder(@Body(new StandardSchemaPipe(order.bodySchema)) body: OperatorCallListOrderCommand): Promise<OperatorCallListOrderOutcome> {
    return runFirmCall(this.runner, this.list.order(body.supplierPartyIds.map(BigInt)));
  }

  @Put(hold.handlerPath)
  @ApiOperation({ operationId: hold.operationId, summary: hold.summary })
  @ApiResponse({ status: 200, description: hold.successResponses[200].description })
  @ApiResponse({ status: 400, description: hold.problemResponses[400].description })
  @ApiResponse({ status: 401, description: hold.problemResponses[401].description })
  @ApiResponse({ status: 403, description: hold.problemResponses[403].description })
  @ApiResponse({ status: 404, description: hold.problemResponses[404].description })
  @ApiResponse({ status: 500, description: hold.problemResponses[500].description })
  @ApiResponse({ status: 503, description: hold.problemResponses[503].description })
  @ResponseSchema(hold.successResponses[200].schema)
  async holdFirm(
    @Param("supplierPartyId", new StandardSchemaPipe(hold.pathSchema.shape.supplierPartyId)) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorFirmHoldOutcome> {
    return holdOutcomeWire(await runFirmCall(this.runner, this.list.hold({ supplierPartyId: BigInt(rawId), principalId: principal.principalId })));
  }
}
