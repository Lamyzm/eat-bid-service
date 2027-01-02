/** @module 책임: 운영자 업체 목록 읽기와 목록 기준 적기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0157). */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmListV1Operations,
  type OperatorFirmListRuleCommand,
  type OperatorFirmListRuleV1Response,
  type OperatorFirmListV1Response,
  type OperatorRecommendableBidsQuery,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ExcludedAreaNotSelectable, FirmListUnavailable } from "../../application/firm-list-failures";
import { ReadFirmList } from "../../application/read-firm-list";
import { SetFirmListRule } from "../../application/set-firm-list-rule";
import { firmListRuleOf, toFirmListResponse, toFirmListRuleResponse } from "./operator-firm-list.presenter";

const read = operatorFirmListV1Operations.getOperatorFirmList;
const setRule = operatorFirmListV1Operations.setOperatorFirmListRule;

function translate(error: unknown): never {
  if (error instanceof ExcludedAreaNotSelectable) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다. 없으면 저장된 값의 결함과 DB 장애가 똑같이 보인다.
  if (error instanceof FirmListUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
  throw error;
}

/** 운영자 전용이다. 전국 업체의 성적과 목록을 나누는 기준이 실리므로 클래스 전체에 guard를 둔다. 바꾼 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorFirmListController {
  constructor(
    private readonly list: ReadFirmList,
    private readonly rule: SetFirmListRule,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 400, description: read.problemResponses[400].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readList(@Query(new StandardSchemaPipe(read.querySchema)) query: OperatorRecommendableBidsQuery): Promise<OperatorFirmListV1Response> {
    return toFirmListResponse(await this.run(this.list.read()), { recommendableBids: query.include === "recommendable-bids" });
  }

  @Put(setRule.handlerPath)
  @ApiOperation({ operationId: setRule.operationId, summary: setRule.summary })
  @ApiResponse({ status: 200, description: setRule.successResponses[200].description })
  @ApiResponse({ status: 400, description: setRule.problemResponses[400].description })
  @ApiResponse({ status: 401, description: setRule.problemResponses[401].description })
  @ApiResponse({ status: 403, description: setRule.problemResponses[403].description })
  @ApiResponse({ status: 500, description: setRule.problemResponses[500].description })
  @ApiResponse({ status: 503, description: setRule.problemResponses[503].description })
  @ResponseSchema(setRule.successResponses[200].schema)
  async setListRule(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(setRule.bodySchema)) body: OperatorFirmListRuleCommand,
  ): Promise<OperatorFirmListRuleV1Response> {
    return toFirmListRuleResponse(await this.run(this.rule.set({ rule: firmListRuleOf(body), actorPrincipalId: principal.principalId })));
  }

  private async run<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      return translate(error);
    }
  }
}
