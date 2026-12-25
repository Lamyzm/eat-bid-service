/** @module 책임: 운영자 지역별 받을 수 보기·바꾸기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0146 결정 6). */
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
  operatorAreaCapacityV1Operations,
  type OperatorAreaCapacitiesV1Response,
  type SetOperatorAreaCapacityCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { AdministerAreaCapacities, AreaCapacityTargetNotFound } from "../../application/administer-area-capacities";
import { toOperatorAreaCapacitiesResponse } from "./operator-area-capacity.presenter";

const list = operatorAreaCapacityV1Operations.listOperatorAreaCapacities;
const set = operatorAreaCapacityV1Operations.setOperatorAreaCapacity;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof AreaCapacityTargetNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다. 받을 수는 고객용 응답에 싣지 않는다(PDR-0044 결정 5). 바꾼 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorAreaCapacityController {
  constructor(private readonly administer: AdministerAreaCapacities, private readonly runner: EffectRunner) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listCapacities(): Promise<OperatorAreaCapacitiesV1Response> {
    try {
      return toOperatorAreaCapacitiesResponse(await this.runner.run(this.administer.list()));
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
  async setCapacity(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("codeValueId", new StandardSchemaPipe(set.pathSchema.shape.codeValueId)) rawId: string,
    @Body(new StandardSchemaPipe(set.bodySchema)) body: SetOperatorAreaCapacityCommand,
  ): Promise<OperatorAreaCapacitiesV1Response> {
    const codeValueId = identifier(rawId);
    try {
      return toOperatorAreaCapacitiesResponse(await this.runner.run(this.administer.set({
        codeValueId,
        capacity: body.capacity,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
