/**
 * @module 책임: 업체 한 곳 운영 판(읽기, `영업 안 함` 켜기·끄기, 업체 전화번호 적기·비우기) HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다
 * (ADR 0094 결정 2·3, #712).
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmSalesV1Operations,
  type OperatorFirmPhoneSeenQuery,
  type OperatorFirmV1Response,
  type SetOperatorFirmDeclineCommand,
  type SetOperatorFirmPhoneCommand,
} from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import { OperatorFirmNotFound, OperatorFirmSales, type OperatorFirmView, type SeenFirmPhone } from "../../application/operator-firm-sales";
import { toOperatorFirmResponse } from "./operator-firm-sales.presenter";

const read = operatorFirmSalesV1Operations.getOperatorFirm;
const decline = operatorFirmSalesV1Operations.setOperatorFirmDecline;
const setPhone = operatorFirmSalesV1Operations.setOperatorFirmPhone;
const clearPhone = operatorFirmSalesV1Operations.clearOperatorFirmPhone;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function seenOf({ seen }: OperatorFirmPhoneSeenQuery): SeenFirmPhone {
  if (seen === undefined) return undefined;
  return seen === "none" ? null : Temporal.Instant.from(seen);
}

function translate(error: unknown): never {
  if (error instanceof OperatorFirmNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof AccountDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다(ADR 0089 결정 9). 업체의 영업 사실과 우리 고객 이름이 실리므로 클래스 전체에 guard를 둔다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorFirmSalesController {
  constructor(
    private readonly sales: OperatorFirmSales,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 400, description: read.problemResponses[400].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  getFirm(
    @Param("supplierPartyId", new StandardSchemaPipe(read.pathSchema.shape.supplierPartyId)) rawId: string,
  ): Promise<OperatorFirmV1Response> {
    return this.respond(() => this.sales.read(identifier(rawId)));
  }

  @Put(decline.handlerPath)
  @ApiOperation({ operationId: decline.operationId, summary: decline.summary })
  @ApiResponse({ status: 200, description: decline.successResponses[200].description })
  @ApiResponse({ status: 400, description: decline.problemResponses[400].description })
  @ApiResponse({ status: 401, description: decline.problemResponses[401].description })
  @ApiResponse({ status: 403, description: decline.problemResponses[403].description })
  @ApiResponse({ status: 404, description: decline.problemResponses[404].description })
  @ApiResponse({ status: 500, description: decline.problemResponses[500].description })
  @ApiResponse({ status: 503, description: decline.problemResponses[503].description })
  @ResponseSchema(decline.successResponses[200].schema)
  setDecline(
    @Param("supplierPartyId", new StandardSchemaPipe(decline.pathSchema.shape.supplierPartyId)) rawId: string,
    @Body(new StandardSchemaPipe(decline.bodySchema)) body: SetOperatorFirmDeclineCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorFirmV1Response> {
    // 처리자는 세션의 principal이다. 누가 바꿨는지를 요청이 고를 수 없다.
    return this.respond(() => this.sales.setDecline(identifier(rawId), body, principal.principalId));
  }

  @Put(setPhone.handlerPath)
  @ApiOperation({ operationId: setPhone.operationId, summary: setPhone.summary })
  @ApiResponse({ status: 200, description: setPhone.successResponses[200].description })
  @ApiResponse({ status: 400, description: setPhone.problemResponses[400].description })
  @ApiResponse({ status: 401, description: setPhone.problemResponses[401].description })
  @ApiResponse({ status: 403, description: setPhone.problemResponses[403].description })
  @ApiResponse({ status: 404, description: setPhone.problemResponses[404].description })
  @ApiResponse({ status: 500, description: setPhone.problemResponses[500].description })
  @ApiResponse({ status: 503, description: setPhone.problemResponses[503].description })
  @ResponseSchema(setPhone.successResponses[200].schema)
  setPhone(
    @Param("supplierPartyId", new StandardSchemaPipe(setPhone.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(setPhone.querySchema)) query: OperatorFirmPhoneSeenQuery,
    @Body(new StandardSchemaPipe(setPhone.bodySchema)) body: SetOperatorFirmPhoneCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorFirmV1Response> {
    return this.respond(() => this.sales.setPhone(
      identifier(rawId),
      { phoneNumber: body.phoneNumber, source: body.source ?? null },
      principal.principalId,
      seenOf(query),
    ));
  }

  @Delete(clearPhone.handlerPath)
  @ApiOperation({ operationId: clearPhone.operationId, summary: clearPhone.summary })
  @ApiResponse({ status: 200, description: clearPhone.successResponses[200].description })
  @ApiResponse({ status: 400, description: clearPhone.problemResponses[400].description })
  @ApiResponse({ status: 401, description: clearPhone.problemResponses[401].description })
  @ApiResponse({ status: 403, description: clearPhone.problemResponses[403].description })
  @ApiResponse({ status: 404, description: clearPhone.problemResponses[404].description })
  @ApiResponse({ status: 500, description: clearPhone.problemResponses[500].description })
  @ApiResponse({ status: 503, description: clearPhone.problemResponses[503].description })
  @ResponseSchema(clearPhone.successResponses[200].schema)
  clearPhone(
    @Param("supplierPartyId", new StandardSchemaPipe(clearPhone.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(clearPhone.querySchema)) query: OperatorFirmPhoneSeenQuery,
  ): Promise<OperatorFirmV1Response> {
    return this.respond(() => this.sales.clearPhone(identifier(rawId), seenOf(query)));
  }

  private async respond(
    run: () => Effect.Effect<OperatorFirmView, AccountDependencyUnavailable | OperatorFirmNotFound>,
  ): Promise<OperatorFirmV1Response> {
    try {
      return toOperatorFirmResponse(await this.runner.run(run()));
    } catch (error) {
      return translate(error);
    }
  }
}
