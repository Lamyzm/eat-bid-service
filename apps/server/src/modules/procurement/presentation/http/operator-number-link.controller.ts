/** @module 책임: 운영자 학습 업체 정하기와 연결 계정 미리 보기·정하기·바꾸기·취소 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0089 결정 3·4). */
import {
  BadRequestException,
  Body,
  Controller,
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
  operatorNumberLinkV1Operations,
  type DesignateLearnedFirmCommand,
  type LearnedFirmDesignationResult,
  type LinkBusinessNumberCommand,
  type NumberLinkCommandResult,
  type NumberLinkPreviewQuery,
  type NumberLinkSituation,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AdministerNumberLink, NumberLinkTargetNotFound } from "../../application/administer-number-link";
import { DesignateLearnedFirm, LearnedFirmWorkspaceNotFound } from "../../application/designate-learned-firm";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import {
  toLearnedFirmDesignationResult,
  toNumberLinkCommandResult,
  toNumberLinkSituation,
} from "./operator-number-link.presenter";

const designate = operatorNumberLinkV1Operations.designateLearnedFirm;
const preview = operatorNumberLinkV1Operations.previewNumberLink;
const link = operatorNumberLinkV1Operations.linkBusinessNumber;
const relink = operatorNumberLinkV1Operations.relinkBusinessNumber;
const cancel = operatorNumberLinkV1Operations.cancelNumberLink;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof NumberLinkTargetNotFound || error instanceof LearnedFirmWorkspaceNotFound) {
    throw new NotFoundException({ code: "NOT_FOUND" });
  }
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 학습 업체는 계정의 값을 만들 업체를, 연결 계정은 번호가 드는 묶음을 정한다(ADR 0089 결정 4·9, ADR 0148 결정 4). 정한 행위자는
 * guard가 해소한 principal이다 — 요청 body로 받지 않는다. 다섯 operation이 같은 `operator` resource 아래라 controller 경로는 하나다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: designate.controllerPath, version: designate.version ?? VERSION_NEUTRAL })
export class OperatorNumberLinkController {
  constructor(
    private readonly designateLearnedFirm: DesignateLearnedFirm,
    private readonly administer: AdministerNumberLink,
    private readonly runner: EffectRunner,
  ) {}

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
      return translate(error);
    }
  }

  @Get(preview.handlerPath)
  @ApiOperation({ operationId: preview.operationId, summary: preview.summary })
  @ApiResponse({ status: 200, description: preview.successResponses[200].description })
  @ApiResponse({ status: 400, description: preview.problemResponses[400].description })
  @ApiResponse({ status: 401, description: preview.problemResponses[401].description })
  @ApiResponse({ status: 403, description: preview.problemResponses[403].description })
  @ApiResponse({ status: 404, description: preview.problemResponses[404].description })
  @ApiResponse({ status: 500, description: preview.problemResponses[500].description })
  @ApiResponse({ status: 503, description: preview.problemResponses[503].description })
  @ResponseSchema(preview.successResponses[200].schema)
  async previewLink(
    @Param("registeredBusinessId", new StandardSchemaPipe(preview.pathSchema.shape.registeredBusinessId)) raw: string,
    @Query(new StandardSchemaPipe(preview.querySchema)) query: NumberLinkPreviewQuery,
  ): Promise<NumberLinkSituation> {
    const target = { registeredBusinessId: identifier(raw), workspaceId: identifier(query.workspaceId) };
    try {
      return toNumberLinkSituation(await this.runner.run(this.administer.preview(target)));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(link.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: link.operationId, summary: link.summary })
  @ApiResponse({ status: 200, description: link.successResponses[200].description })
  @ApiResponse({ status: 400, description: link.problemResponses[400].description })
  @ApiResponse({ status: 401, description: link.problemResponses[401].description })
  @ApiResponse({ status: 403, description: link.problemResponses[403].description })
  @ApiResponse({ status: 404, description: link.problemResponses[404].description })
  @ApiResponse({ status: 500, description: link.problemResponses[500].description })
  @ApiResponse({ status: 503, description: link.problemResponses[503].description })
  @ResponseSchema(link.successResponses[200].schema)
  async linkNumber(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("registeredBusinessId", new StandardSchemaPipe(link.pathSchema.shape.registeredBusinessId)) raw: string,
    @Body(new StandardSchemaPipe(link.bodySchema)) body: LinkBusinessNumberCommand,
  ): Promise<NumberLinkCommandResult> {
    const target = { registeredBusinessId: identifier(raw), workspaceId: identifier(body.workspaceId) };
    try {
      return toNumberLinkCommandResult(await this.runner.run(this.administer.link({
        ...target,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(relink.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: relink.operationId, summary: relink.summary })
  @ApiResponse({ status: 200, description: relink.successResponses[200].description })
  @ApiResponse({ status: 400, description: relink.problemResponses[400].description })
  @ApiResponse({ status: 401, description: relink.problemResponses[401].description })
  @ApiResponse({ status: 403, description: relink.problemResponses[403].description })
  @ApiResponse({ status: 404, description: relink.problemResponses[404].description })
  @ApiResponse({ status: 500, description: relink.problemResponses[500].description })
  @ApiResponse({ status: 503, description: relink.problemResponses[503].description })
  @ResponseSchema(relink.successResponses[200].schema)
  async relinkNumber(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("registeredBusinessId", new StandardSchemaPipe(relink.pathSchema.shape.registeredBusinessId)) raw: string,
    @Body(new StandardSchemaPipe(relink.bodySchema)) body: LinkBusinessNumberCommand,
  ): Promise<NumberLinkCommandResult> {
    const target = { registeredBusinessId: identifier(raw), workspaceId: identifier(body.workspaceId) };
    try {
      return toNumberLinkCommandResult(await this.runner.run(this.administer.relink({
        ...target,
        actorPrincipalId: principal.principalId,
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
  async cancelLink(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessNumberLinkId", new StandardSchemaPipe(cancel.pathSchema.shape.businessNumberLinkId)) raw: string,
  ): Promise<NumberLinkCommandResult> {
    const businessNumberLinkId = identifier(raw);
    try {
      return toNumberLinkCommandResult(await this.runner.run(this.administer.cancel({
        businessNumberLinkId,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
