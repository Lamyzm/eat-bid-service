/** @module 책임: 운영자 사업장 지역 보기·바꾸기와 지역 모르는 사업장 목록 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(#482). */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Put,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  maxOperatorUnsetBusinesses,
  operatorBusinessAreaV1Operations,
  type OperatorBusinessAreasV1Response,
  type OperatorUnsetBusinessesV1Response,
  type SetOperatorBusinessAreasCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import {
  AdministerBusinessAreas,
  BusinessAreaTargetNotFound,
  NotEligibilityArea,
} from "../../application/administer-business-areas";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toOperatorBusinessAreasResponse, toOperatorUnsetBusinessesResponse } from "./operator-business-area.presenter";

const read = operatorBusinessAreaV1Operations.getOperatorBusinessAreas;
const set = operatorBusinessAreaV1Operations.setOperatorBusinessAreas;
const unset = operatorBusinessAreaV1Operations.listOperatorUnsetBusinesses;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof BusinessAreaTargetNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  // 화면은 참가제한지역 목록에서만 고르므로 이 거절은 호출자 결함이다. 어느 id인지는 본문에 싣지 않는다.
  if (error instanceof NotEligibilityArea) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 지역은 고객이 받을 넣을 공고 목록을 정하므로 고객에게 고르게 하지 않는다(#502 결정 4). 정한 행위자는 guard가
 * 해소한 principal이다 — 요청 body로 받지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorBusinessAreaController {
  constructor(
    private readonly administer: AdministerBusinessAreas,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readAreas(
    @Param("workspaceId", new StandardSchemaPipe(read.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorBusinessAreasV1Response> {
    const workspaceId = identifier(rawId);
    try {
      return toOperatorBusinessAreasResponse(await this.runner.run(this.administer.get(workspaceId)));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(set.handlerPath)
  @ApiOperation({ operationId: set.operationId, summary: set.summary })
  @ApiResponse({ status: 200, description: set.successResponses[200].description })
  @ApiResponse({ status: 400, description: set.problemResponses[400].description })
  @ApiResponse({ status: 401, description: set.problemResponses[401].description })
  @ApiResponse({ status: 403, description: set.problemResponses[403].description })
  @ApiResponse({ status: 404, description: set.problemResponses[404].description })
  @ApiResponse({ status: 500, description: set.problemResponses[500].description })
  @ApiResponse({ status: 503, description: set.problemResponses[503].description })
  @ResponseSchema(set.successResponses[200].schema)
  async setAreas(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(set.pathSchema.shape.workspaceId)) rawWorkspaceId: string,
    @Param("businessId", new StandardSchemaPipe(set.pathSchema.shape.businessId)) rawBusinessId: string,
    @Body(new StandardSchemaPipe(set.bodySchema)) body: SetOperatorBusinessAreasCommand,
  ): Promise<OperatorBusinessAreasV1Response> {
    const input = {
      workspaceId: identifier(rawWorkspaceId),
      registeredBusinessId: identifier(rawBusinessId),
      codeValueIds: body.codeValueIds.map(identifier),
      actorPrincipalId: principal.principalId,
    };
    try {
      return toOperatorBusinessAreasResponse(await this.runner.run(this.administer.set(input)));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(unset.handlerPath)
  @ApiOperation({ operationId: unset.operationId, summary: unset.summary })
  @ApiResponse({ status: 200, description: unset.successResponses[200].description })
  @ApiResponse({ status: 401, description: unset.problemResponses[401].description })
  @ApiResponse({ status: 403, description: unset.problemResponses[403].description })
  @ApiResponse({ status: 500, description: unset.problemResponses[500].description })
  @ApiResponse({ status: 503, description: unset.problemResponses[503].description })
  @ResponseSchema(unset.successResponses[200].schema)
  async listUnset(): Promise<OperatorUnsetBusinessesV1Response> {
    try {
      return toOperatorUnsetBusinessesResponse(await this.runner.run(this.administer.listUnset(maxOperatorUnsetBusinesses)));
    } catch (error) {
      return translate(error);
    }
  }
}
