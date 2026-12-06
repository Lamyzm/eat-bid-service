/** @module 책임: 운영자 학습 맞춤 스위치 목록·켜기·끄기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0076 결정 7). */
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
  operatorLearnedPickV1Operations,
  type EnableLearnedPickCommand,
  type LearnedPickSwitchCommandResult,
  type OperatorLearnedPickSwitchesV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AdministerLearnedPickSwitch, LearnedPickWorkspaceNotFound } from "../../application/administer-learned-pick-switch";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toLearnedPickSwitchCommandResult, toOperatorLearnedPickSwitchesResponse } from "./operator-learned-pick.presenter";

const list = operatorLearnedPickV1Operations.listLearnedPickSwitches;
const enable = operatorLearnedPickV1Operations.enableLearnedPick;
const disable = operatorLearnedPickV1Operations.disableLearnedPick;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof LearnedPickWorkspaceNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 스위치는 어느 손님 업체에 학습 맞춤 값을 계산하고 보일지를 정한다(ADR 0076 결정 3·7). 켜고 끈 행위자는 guard가
 * 해소한 principal이다 — 요청 body로 받지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorLearnedPickController {
  constructor(private readonly administer: AdministerLearnedPickSwitch, private readonly runner: EffectRunner) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listSwitches(): Promise<OperatorLearnedPickSwitchesV1Response> {
    try {
      return toOperatorLearnedPickSwitchesResponse(await this.runner.run(this.administer.list()));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(enable.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: enable.operationId, summary: enable.summary })
  @ApiResponse({ status: 200, description: enable.successResponses[200].description })
  @ApiResponse({ status: 400, description: enable.problemResponses[400].description })
  @ApiResponse({ status: 401, description: enable.problemResponses[401].description })
  @ApiResponse({ status: 403, description: enable.problemResponses[403].description })
  @ApiResponse({ status: 404, description: enable.problemResponses[404].description })
  @ApiResponse({ status: 500, description: enable.problemResponses[500].description })
  @ApiResponse({ status: 503, description: enable.problemResponses[503].description })
  @ResponseSchema(enable.successResponses[200].schema)
  async enableSwitch(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(enable.bodySchema)) body: EnableLearnedPickCommand,
  ): Promise<LearnedPickSwitchCommandResult> {
    try {
      return toLearnedPickSwitchCommandResult(await this.runner.run(this.administer.enable({
        workspaceId: identifier(body.workspaceId),
        supplierPartyId: identifier(body.supplierPartyId),
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(disable.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: disable.operationId, summary: disable.summary })
  @ApiResponse({ status: 200, description: disable.successResponses[200].description })
  @ApiResponse({ status: 400, description: disable.problemResponses[400].description })
  @ApiResponse({ status: 401, description: disable.problemResponses[401].description })
  @ApiResponse({ status: 403, description: disable.problemResponses[403].description })
  @ApiResponse({ status: 404, description: disable.problemResponses[404].description })
  @ApiResponse({ status: 500, description: disable.problemResponses[500].description })
  @ApiResponse({ status: 503, description: disable.problemResponses[503].description })
  @ResponseSchema(disable.successResponses[200].schema)
  async disableSwitch(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("workspaceId", new StandardSchemaPipe(disable.pathSchema.shape.workspaceId)) rawWorkspaceId: string,
  ): Promise<LearnedPickSwitchCommandResult> {
    const workspaceId = identifier(rawWorkspaceId);
    try {
      return toLearnedPickSwitchCommandResult(await this.runner.run(this.administer.disable({
        workspaceId,
        actorPrincipalId: principal.principalId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
