/** @module 책임: 운영자 칸 수 보기·바꾸기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0146 결정 3). */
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
  operatorBusinessSlotsV1Operations,
  type OperatorBusinessSlotsV1Response,
  type SetOperatorBusinessSlotsCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import {
  AdministerBusinessSlots,
  BusinessSlotsUnavailable,
  BusinessSlotsWorkspaceNotFound,
} from "../../application/administer-business-slots";
import { toOperatorBusinessSlotsResponse } from "./operator-business-slots.presenter";

const read = operatorBusinessSlotsV1Operations.getOperatorBusinessSlots;
const set = operatorBusinessSlotsV1Operations.setOperatorBusinessSlots;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof BusinessSlotsWorkspaceNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof BusinessSlotsUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다. 칸 수는 고객용 응답에 싣지 않는다(PDR-0044 결정 5). 바꾼 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorBusinessSlotsController {
  constructor(private readonly administer: AdministerBusinessSlots, private readonly runner: EffectRunner) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readSlots(
    @Param("workspaceId", new StandardSchemaPipe(read.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorBusinessSlotsV1Response> {
    const workspaceId = identifier(rawId);
    try {
      return toOperatorBusinessSlotsResponse(await this.runner.run(this.administer.get(workspaceId)));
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
  async setSlots(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(set.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(set.bodySchema)) body: SetOperatorBusinessSlotsCommand,
  ): Promise<OperatorBusinessSlotsV1Response> {
    const workspaceId = identifier(rawId);
    try {
      return toOperatorBusinessSlotsResponse(await this.runner.run(this.administer.set({
        workspaceId,
        slots: body.slots,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
