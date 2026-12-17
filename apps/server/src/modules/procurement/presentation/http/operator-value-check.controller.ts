/** @module 책임: 운영자 확인 대상 목록·넣기·빼기·성적 읽기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0090 결정 8). */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Query,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorValueCheckV1Operations,
  type AddValueCheckTargetCommand,
  type ValueCheckCommandResult,
  type ValueCheckScoreQuery,
  type ValueCheckScoreV1Response,
  type ValueCheckTargetsV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AdministerValueCheck, ValueCheckReasonBlank } from "../../application/administer-value-check";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { ReadValueCheckScore, ValueCheckRangeInvalid } from "../../application/read-value-check-score";
import { toValueCheckScoreResponse } from "./operator-value-check-score.presenter";
import { toValueCheckCommandResult, toValueCheckTargetsResponse } from "./operator-value-check.presenter";

const list = operatorValueCheckV1Operations.listValueCheckTargets;
const add = operatorValueCheckV1Operations.addValueCheckTarget;
const remove = operatorValueCheckV1Operations.removeValueCheckTarget;
const score = operatorValueCheckV1Operations.getValueCheckScore;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof ValueCheckReasonBlank || error instanceof ValueCheckRangeInvalid) {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 고객이 아닌 업체의 성적을 계산할 대상을 정한다(ADR 0090 결정 6). 넣고 뺀 행위자는 guard가 해소한 principal이다 —
 * 요청 body로 받지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorValueCheckController {
  constructor(
    private readonly administer: AdministerValueCheck,
    private readonly scores: ReadValueCheckScore,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listTargets(): Promise<ValueCheckTargetsV1Response> {
    try {
      return toValueCheckTargetsResponse(await this.runner.run(this.administer.list()));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(score.handlerPath)
  @ApiOperation({ operationId: score.operationId, summary: score.summary })
  @ApiResponse({ status: 200, description: score.successResponses[200].description })
  @ApiResponse({ status: 400, description: score.problemResponses[400].description })
  @ApiResponse({ status: 401, description: score.problemResponses[401].description })
  @ApiResponse({ status: 403, description: score.problemResponses[403].description })
  @ApiResponse({ status: 500, description: score.problemResponses[500].description })
  @ApiResponse({ status: 503, description: score.problemResponses[503].description })
  @ResponseSchema(score.successResponses[200].schema)
  async readScore(
    @Param("valueCheckTargetId", new StandardSchemaPipe(score.pathSchema.shape.valueCheckTargetId)) rawTargetId: string,
    @Query(new StandardSchemaPipe(score.querySchema)) query: ValueCheckScoreQuery,
  ): Promise<ValueCheckScoreV1Response> {
    const valueCheckTargetId = identifier(rawTargetId);
    try {
      const read = this.scores.read(valueCheckTargetId, {
        withModels: query.include === "models",
        range: { ...query.from === undefined ? {} : { from: query.from }, ...query.to === undefined ? {} : { to: query.to } },
      });
      return toValueCheckScoreResponse(valueCheckTargetId, await this.runner.run(read));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(add.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: add.operationId, summary: add.summary })
  @ApiResponse({ status: 200, description: add.successResponses[200].description })
  @ApiResponse({ status: 400, description: add.problemResponses[400].description })
  @ApiResponse({ status: 401, description: add.problemResponses[401].description })
  @ApiResponse({ status: 403, description: add.problemResponses[403].description })
  @ApiResponse({ status: 500, description: add.problemResponses[500].description })
  @ApiResponse({ status: 503, description: add.problemResponses[503].description })
  @ResponseSchema(add.successResponses[200].schema)
  async addTarget(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(add.bodySchema)) body: AddValueCheckTargetCommand,
  ): Promise<ValueCheckCommandResult> {
    try {
      return toValueCheckCommandResult(await this.runner.run(this.administer.add({
        businessNumber: body.businessNumber,
        reason: body.reason,
        ...body.periodMonths === undefined ? {} : { periodMonths: body.periodMonths },
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(remove.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: remove.operationId, summary: remove.summary })
  @ApiResponse({ status: 200, description: remove.successResponses[200].description })
  @ApiResponse({ status: 400, description: remove.problemResponses[400].description })
  @ApiResponse({ status: 401, description: remove.problemResponses[401].description })
  @ApiResponse({ status: 403, description: remove.problemResponses[403].description })
  @ApiResponse({ status: 500, description: remove.problemResponses[500].description })
  @ApiResponse({ status: 503, description: remove.problemResponses[503].description })
  @ResponseSchema(remove.successResponses[200].schema)
  async removeTarget(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("valueCheckTargetId", new StandardSchemaPipe(remove.pathSchema.shape.valueCheckTargetId)) rawTargetId: string,
  ): Promise<ValueCheckCommandResult> {
    const valueCheckTargetId = identifier(rawTargetId);
    try {
      return toValueCheckCommandResult(await this.runner.run(this.administer.remove({
        valueCheckTargetId,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
