/** @module 책임: 운영자 학습 업체 정하기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0089 결정 4). */
import { BadRequestException, Body, Controller, HttpCode, NotFoundException, Post, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorLearnedFirmDesignationV1Operations,
  type DesignateLearnedFirmCommand,
  type LearnedFirmDesignationResult,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { DesignateLearnedFirm, LearnedFirmWorkspaceNotFound } from "../../../application/designate-learned-firm";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { toLearnedFirmDesignationResult } from "./operator-learned-firm-designation.presenter";

const designate = operatorLearnedFirmDesignationV1Operations.designateLearnedFirm;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

/** 운영자 전용이다. 정한 행위자는 guard가 해소한 principal이다 — 요청 body로 받지 않는다. */
@UseGuards(OperatorGuard)
@Controller({ path: designate.controllerPath, version: designate.version ?? VERSION_NEUTRAL })
export class OperatorLearnedFirmDesignationController {
  constructor(private readonly designateLearnedFirm: DesignateLearnedFirm, private readonly runner: EffectRunner) {}

  @Post(designate.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: designate.operationId, summary: designate.summary })
  @ApiResponse({ status: 200, description: designate.successResponses[200].description })
  @ApiResponse({ status: 400, description: designate.problemResponses[400].description })
  @ApiResponse({ status: 401, description: designate.problemResponses[401].description })
  @ApiResponse({ status: 403, description: designate.problemResponses[403].description })
  @ApiResponse({ status: 404, description: designate.problemResponses[404].description })
  @ApiResponse({ status: 500, description: designate.problemResponses[500].description })
  @ApiResponse({ status: 503, description: designate.problemResponses[503].description })
  @ResponseSchema(designate.successResponses[200].schema)
  async designateFirm(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(designate.bodySchema)) body: DesignateLearnedFirmCommand,
  ): Promise<LearnedFirmDesignationResult> {
    try {
      return toLearnedFirmDesignationResult(await this.runner.run(this.designateLearnedFirm.designate({
        workspaceId: identifier(body.workspaceId),
        supplierPartyId: identifier(body.supplierPartyId),
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      if (error instanceof LearnedFirmWorkspaceNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
