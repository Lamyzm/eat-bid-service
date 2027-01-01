/** @module 책임: 운영자 계정 자리 보기, 넣기, 빼기와 고를 자리 목록 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0152). */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorAccountSeatV1Operations,
  type AddOperatorAccountSeatsCommand,
  type OperatorAccountSeatsV1Response,
  type OperatorSeatsQuery,
  type OperatorSeatsV1Response,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import {
  AccountSeatNotFound,
  AccountSeatsUnavailable,
  AdministerAccountSeats,
  SeatAreaNotSelectable,
} from "../../application/administer-account-seats";
import { toOperatorAccountSeatsResponse, toOperatorSeatsResponse } from "./operator-account-seat.presenter";

const read = operatorAccountSeatV1Operations.getOperatorAccountSeats;
const add = operatorAccountSeatV1Operations.addOperatorAccountSeats;
const remove = operatorAccountSeatV1Operations.removeOperatorAccountSeat;
const list = operatorAccountSeatV1Operations.listOperatorSeats;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof AccountSeatNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof SeatAreaNotSelectable) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다. 없으면 품목 코드가 빠진 것과 DB 장애가 똑같이 보인다.
  if (error instanceof AccountSeatsUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
  throw error;
}

/** 운영자 전용이다. 자리와 같은 자리의 다른 계정은 고객용 응답에 싣지 않는다(ADR 0152 결정 7). 바꾼 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorAccountSeatController {
  constructor(private readonly administer: AdministerAccountSeats, private readonly runner: EffectRunner) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 400, description: list.problemResponses[400].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listSeats(@Query(new StandardSchemaPipe(list.querySchema)) query: OperatorSeatsQuery): Promise<OperatorSeatsV1Response> {
    return toOperatorSeatsResponse(await this.run(this.administer.list()), query.include === "whole-sido");
  }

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
  ): Promise<OperatorAccountSeatsV1Response> {
    return toOperatorAccountSeatsResponse(await this.run(this.administer.get(identifier(rawId))));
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
  async addSeats(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(add.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(add.bodySchema)) body: AddOperatorAccountSeatsCommand,
  ): Promise<OperatorAccountSeatsV1Response> {
    return toOperatorAccountSeatsResponse(await this.run(this.administer.add({
      workspaceId: identifier(rawId),
      areaCodeValueIds: body.areaCodeValueIds.map(identifier),
      items: body.items,
      actorPrincipalId: principal.principalId,
    })));
  }

  @Delete(remove.handlerPath)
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
    @Param("accountSeatId", new StandardSchemaPipe(remove.pathSchema.shape.accountSeatId)) rawSeatId: string,
  ): Promise<OperatorAccountSeatsV1Response> {
    return toOperatorAccountSeatsResponse(await this.run(this.administer.remove({
      workspaceId: identifier(rawId),
      accountSeatId: identifier(rawSeatId),
      actorPrincipalId: principal.principalId,
    })));
  }

  private async run<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      return translate(error);
    }
  }
}
