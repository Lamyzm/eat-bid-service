/** @module 책임: 운영자 연락처·입금 계좌 설정의 조회·교체 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0089 결정 7·9). */
import {
  Body,
  Controller,
  Get,
  Put,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorContactSettingV1Operations,
  type OperatorContactSettingV1Response,
  type PutOperatorContactSettingCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ContactDependencyUnavailable } from "../../application/contact-repository";
import { GetOperatorContactSetting, ReplaceOperatorContactSetting } from "../../application/manage-contacts";
import { toOperatorContactSettingResponse } from "./contact.presenter";

const read = operatorContactSettingV1Operations.getOperatorContactSetting;
const replace = operatorContactSettingV1Operations.putOperatorContactSetting;

function translate(error: unknown): never {
  if (error instanceof ContactDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다. 계좌는 모든 고객에게 보이므로 쓰기를 손님에게 열면 입금이 다른 곳으로 간다(ADR 0089 결정 9). */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorContactSettingController {
  constructor(
    private readonly getSetting: GetOperatorContactSetting,
    private readonly replaceSetting: ReplaceOperatorContactSetting,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async read(): Promise<OperatorContactSettingV1Response> {
    try {
      return toOperatorContactSettingResponse(await this.runner.run(this.getSetting.execute()));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(replace.handlerPath)
  @ApiOperation({ operationId: replace.operationId, summary: replace.summary })
  @ApiResponse({ status: 200, description: replace.successResponses[200].description })
  @ApiResponse({ status: 400, description: replace.problemResponses[400].description })
  @ApiResponse({ status: 401, description: replace.problemResponses[401].description })
  @ApiResponse({ status: 403, description: replace.problemResponses[403].description })
  @ApiResponse({ status: 500, description: replace.problemResponses[500].description })
  @ApiResponse({ status: 503, description: replace.problemResponses[503].description })
  @ResponseSchema(replace.successResponses[200].schema)
  async replace(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(replace.bodySchema)) body: PutOperatorContactSettingCommand,
  ): Promise<OperatorContactSettingV1Response> {
    try {
      return toOperatorContactSettingResponse(await this.runner.run(this.replaceSetting.execute({ principal, contact: body })));
    } catch (error) {
      return translate(error);
    }
  }
}
