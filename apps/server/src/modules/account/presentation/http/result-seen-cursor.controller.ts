/** @module 책임: 내 결과 '확인함' 커서를 옮기는 HTTP 계약을 use case와 공개 응답으로 잇는다(ADR 0129 결정 2). */
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myResultSeenCursorV1Operations,
  type MarkMyResultsSeenCommandInput,
  type MyResultSeenCursorV1Response,
} from "@eatbid/contracts";
import { parseInstantText, type Temporal } from "@eatbid/domain";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { MarkMyResultsSeen } from "../../application/mark-my-results-seen";
import { ResultSeenCursorDependencyUnavailable } from "../../application/result-seen-cursor-repository";
import { toMyResultSeenCursorResponse } from "./result-seen-cursor.presenter";

const mark = myResultSeenCursorV1Operations.markMyResultsSeen;

/** use case의 예상 실패만 공개 taxonomy로 번역하고 알 수 없는 결함은 전역 필터에 맡긴다. */
function translate(error: unknown): never {
  if (error instanceof ResultSeenCursorDependencyUnavailable) {
    throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  }
  throw error;
}

@UseGuards(PrincipalGuard)
@Controller({ path: mark.controllerPath, version: mark.version ?? VERSION_NEUTRAL })
export class ResultSeenCursorController {
  constructor(
    private readonly markMyResultsSeen: MarkMyResultsSeen,
    private readonly effectRunner: EffectRunner,
  ) {}

  @Post(mark.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: mark.operationId, summary: mark.summary })
  @ApiResponse({ status: 200, description: mark.successResponses[200].description })
  @ApiResponse({ status: 400, description: mark.problemResponses[400].description })
  @ApiResponse({ status: 401, description: mark.problemResponses[401].description })
  @ApiResponse({ status: 403, description: mark.problemResponses[403].description })
  @ResponseSchema(mark.successResponses[200].schema)
  async mark(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(mark.bodySchema)) body: MarkMyResultsSeenCommandInput,
  ): Promise<MyResultSeenCursorV1Response> {
    let seenThrough: Temporal.Instant;
    try {
      seenThrough = parseInstantText(body.seenThrough);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toMyResultSeenCursorResponse(await this.effectRunner.run(this.markMyResultsSeen.execute({ principal, seenThrough })));
    } catch (error) {
      return translate(error);
    }
  }
}
