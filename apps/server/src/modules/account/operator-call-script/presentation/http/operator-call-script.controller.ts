/** @module 책임: 통화하면서 보는 글의 읽기와 저장 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0158). */
import { Body, Controller, Get, Put, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorCallScriptV1Operations,
  type OperatorCallScriptRevision,
  type OperatorCallScriptSaveOutcome,
  type OperatorCallScriptV1Response,
  type SetOperatorCallScriptCommand,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { bigintText, instantText } from "../../../../../platform/http/wire";
import { CallScripts, CallScriptUnavailable, type CallScriptRecord } from "../../application/call-script";

const read = operatorCallScriptV1Operations.getOperatorCallScript;
const save = operatorCallScriptV1Operations.setOperatorCallScript;

const revisionWire = (record: CallScriptRecord): OperatorCallScriptRevision => ({
  changeId: bigintText(record.changeId),
  script: record.script,
  changedAt: instantText(record.changedAt),
  changedByPrincipalId: bigintText(record.changedByPrincipalId),
});

/** 운영자 전용이다. 바꾼 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorCallScriptController {
  constructor(
    private readonly scripts: CallScripts,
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
  async readScript(): Promise<OperatorCallScriptV1Response> {
    const current = await this.run(this.scripts.read());
    return { current: current === null ? null : revisionWire(current) };
  }

  @Put(save.handlerPath)
  @ApiOperation({ operationId: save.operationId, summary: save.summary })
  @ApiResponse({ status: 200, description: save.successResponses[200].description })
  @ApiResponse({ status: 400, description: save.problemResponses[400].description })
  @ApiResponse({ status: 401, description: save.problemResponses[401].description })
  @ApiResponse({ status: 403, description: save.problemResponses[403].description })
  @ApiResponse({ status: 500, description: save.problemResponses[500].description })
  @ApiResponse({ status: 503, description: save.problemResponses[503].description })
  @ResponseSchema(save.successResponses[200].schema)
  async saveScript(
    @Body(new StandardSchemaPipe(save.bodySchema)) body: SetOperatorCallScriptCommand,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorCallScriptSaveOutcome> {
    const { kind, current } = await this.run(this.scripts.save({
      basedOnChangeId: body.basedOnChangeId === null ? null : BigInt(body.basedOnChangeId),
      script: body.script,
      principalId: principal.principalId,
    }));
    return { kind, current: revisionWire(current) };
  }

  private async run<A>(effect: Effect.Effect<A, CallScriptUnavailable>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다.
      if (error instanceof CallScriptUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      throw error;
    }
  }
}
