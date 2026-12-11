/** @module 책임: 운영자 계정 이용권 조회·발급·연장·취소·해지·일괄 연장 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다. */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorAccountPassV1Operations,
  type AccountPassCommandResult,
  type AccountPassLength,
  type AccountPassSeatTarget,
  type AccountPassTerminationPoint,
  type BulkAccountPassExtensionResult,
  type BulkExtendAccountPassCommand,
  type CancelAccountPassCommand,
  type ExtendAccountPassCommand,
  type GrantAccountPassCommand,
  type OperatorAccountPassV1Response,
  type TerminateAccountPassCommand,
} from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountPassUnavailable, AccountPassWorkspaceNotFound, type SeatTarget } from "../../application/account-pass-store";
import { AdministerAccountPasses } from "../../application/administer-account-passes";
import type { AccountPassLength as DomainLength, AccountPassTerminationPoint as DomainPoint } from "../../domain/account-pass-period";
import {
  toAccountPassCommandResult,
  toBulkAccountPassExtensionResult,
  toOperatorAccountPassResponse,
} from "./operator-account-pass.presenter";

const read = operatorAccountPassV1Operations.getOperatorAccountPass;
const grant = operatorAccountPassV1Operations.grantAccountPass;
const extend = operatorAccountPassV1Operations.extendAccountPass;
const cancel = operatorAccountPassV1Operations.cancelAccountPass;
const terminate = operatorAccountPassV1Operations.terminateAccountPass;
const bulk = operatorAccountPassV1Operations.bulkExtendAccountPasses;

export function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function length(wire: AccountPassLength): DomainLength {
  return wire.kind === "months" ? wire : { kind: "until", expiresOn: Temporal.PlainDate.from(wire.expiresOn) };
}

function point(wire: AccountPassTerminationPoint): DomainPoint {
  return wire.kind === "on" ? { kind: "on", expiresOn: Temporal.PlainDate.from(wire.expiresOn) } : wire;
}

export function seatTarget(wire: AccountPassSeatTarget): SeatTarget {
  return { regionCodeValueId: identifier(wire.regionCodeValueId), item: wire.item };
}

export function translate(error: unknown): never {
  if (error instanceof AccountPassWorkspaceNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof AccountPassUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다(ADR 0089 결정 9). 변경 기록의 처리자는 guard가 해소한 principal이다 — 요청 body로 받지 않는다. 경로 순서는
 * registry와 같다: 일괄 연장은 계정 경로와 다른 resource 이름이라 `:workspaceId`에 먹히지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorAccountPassController {
  constructor(private readonly administer: AdministerAccountPasses, private readonly runner: EffectRunner) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readPass(
    @Param("workspaceId", new StandardSchemaPipe(read.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorAccountPassV1Response> {
    try {
      return toOperatorAccountPassResponse(await this.runner.run(this.administer.read(identifier(rawId))));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(grant.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: grant.operationId, summary: grant.summary })
  @ApiResponse({ status: 200, description: grant.successResponses[200].description })
  @ApiResponse({ status: 400, description: grant.problemResponses[400].description })
  @ApiResponse({ status: 401, description: grant.problemResponses[401].description })
  @ApiResponse({ status: 403, description: grant.problemResponses[403].description })
  @ApiResponse({ status: 404, description: grant.problemResponses[404].description })
  @ApiResponse({ status: 500, description: grant.problemResponses[500].description })
  @ApiResponse({ status: 503, description: grant.problemResponses[503].description })
  @ResponseSchema(grant.successResponses[200].schema)
  async grantPass(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(grant.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(grant.bodySchema)) body: GrantAccountPassCommand,
  ): Promise<AccountPassCommandResult> {
    try {
      return toAccountPassCommandResult(await this.runner.run(this.administer.grant({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        length: length(body.length),
        reason: body.reason,
        payerName: body.payerName ?? null,
        memo: body.memo ?? null,
        seats: body.seats?.map(seatTarget),
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(extend.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: extend.operationId, summary: extend.summary })
  @ApiResponse({ status: 200, description: extend.successResponses[200].description })
  @ApiResponse({ status: 400, description: extend.problemResponses[400].description })
  @ApiResponse({ status: 401, description: extend.problemResponses[401].description })
  @ApiResponse({ status: 403, description: extend.problemResponses[403].description })
  @ApiResponse({ status: 404, description: extend.problemResponses[404].description })
  @ApiResponse({ status: 500, description: extend.problemResponses[500].description })
  @ApiResponse({ status: 503, description: extend.problemResponses[503].description })
  @ResponseSchema(extend.successResponses[200].schema)
  async extendPass(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(extend.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(extend.bodySchema)) body: ExtendAccountPassCommand,
  ): Promise<AccountPassCommandResult> {
    try {
      return toAccountPassCommandResult(await this.runner.run(this.administer.extend({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        length: length(body.length),
        reason: body.reason,
        payerName: body.payerName ?? null,
        memo: body.memo ?? null,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(cancel.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: cancel.operationId, summary: cancel.summary })
  @ApiResponse({ status: 200, description: cancel.successResponses[200].description })
  @ApiResponse({ status: 400, description: cancel.problemResponses[400].description })
  @ApiResponse({ status: 401, description: cancel.problemResponses[401].description })
  @ApiResponse({ status: 403, description: cancel.problemResponses[403].description })
  @ApiResponse({ status: 404, description: cancel.problemResponses[404].description })
  @ApiResponse({ status: 500, description: cancel.problemResponses[500].description })
  @ApiResponse({ status: 503, description: cancel.problemResponses[503].description })
  @ResponseSchema(cancel.successResponses[200].schema)
  async cancelPass(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(cancel.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(cancel.bodySchema)) body: CancelAccountPassCommand,
  ): Promise<AccountPassCommandResult> {
    try {
      return toAccountPassCommandResult(await this.runner.run(this.administer.cancel({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        accountPassId: identifier(body.accountPassId),
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(terminate.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: terminate.operationId, summary: terminate.summary })
  @ApiResponse({ status: 200, description: terminate.successResponses[200].description })
  @ApiResponse({ status: 400, description: terminate.problemResponses[400].description })
  @ApiResponse({ status: 401, description: terminate.problemResponses[401].description })
  @ApiResponse({ status: 403, description: terminate.problemResponses[403].description })
  @ApiResponse({ status: 404, description: terminate.problemResponses[404].description })
  @ApiResponse({ status: 500, description: terminate.problemResponses[500].description })
  @ApiResponse({ status: 503, description: terminate.problemResponses[503].description })
  @ResponseSchema(terminate.successResponses[200].schema)
  async terminatePass(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(terminate.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(terminate.bodySchema)) body: TerminateAccountPassCommand,
  ): Promise<AccountPassCommandResult> {
    try {
      return toAccountPassCommandResult(await this.runner.run(this.administer.terminate({
        actorPrincipalId: principal.principalId,
        workspaceId: identifier(rawId),
        confirmWorkspaceId: identifier(body.confirmWorkspaceId),
        point: point(body.point),
        reason: body.reason,
        memo: body.memo ?? null,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(bulk.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: bulk.operationId, summary: bulk.summary })
  @ApiResponse({ status: 200, description: bulk.successResponses[200].description })
  @ApiResponse({ status: 400, description: bulk.problemResponses[400].description })
  @ApiResponse({ status: 401, description: bulk.problemResponses[401].description })
  @ApiResponse({ status: 403, description: bulk.problemResponses[403].description })
  @ApiResponse({ status: 500, description: bulk.problemResponses[500].description })
  @ApiResponse({ status: 503, description: bulk.problemResponses[503].description })
  @ResponseSchema(bulk.successResponses[200].schema)
  async bulkExtend(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(bulk.bodySchema)) body: BulkExtendAccountPassCommand,
  ): Promise<BulkAccountPassExtensionResult> {
    try {
      const items = await this.runner.run(this.administer.bulkExtend({
        actorPrincipalId: principal.principalId,
        requestId: body.requestId,
        workspaceIds: body.workspaceIds.map(identifier),
        months: body.months,
        reason: body.reason,
        memo: body.memo ?? null,
      }));
      return toBulkAccountPassExtensionResult(body.requestId, items);
    } catch (error) {
      return translate(error);
    }
  }
}
