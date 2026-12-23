/** @module 책임: 오늘 수집 HTTP 계약(`listTodayIntake`)을 로그인 인가·query·use case·공개 응답과 실패(사라진 쪽 키 400·원장 503)로 잇는다(05 §5.5). */
import {
  BadRequestException,
  Controller,
  Get,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { intakeTodayV1Operations, type IntakeTodayQuery, type IntakeTodayV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { IntakeTodayCursorMissing, IntakeTodayUnavailable, ReadIntakeToday } from "../../application/intake-today";
import { toIntakeTodayResponse } from "./intake-today.presenter";

const operation = intakeTodayV1Operations.listTodayIntake;

function httpFailure(error: unknown): unknown {
  if (error instanceof IntakeTodayCursorMissing) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof IntakeTodayUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * 계정과 무관한 공개 수집 사실이지만 판단 재료 화면과 같이 로그인 뒤에만 연다. 요구 수준은 수집 표지와 같은 `provider_session`이다(ADR 0032).
 * class에 guard를 붙이는 이유는 새 handler가 decorator를 빠뜨려 혼자 공개되는 일을 막기 위해서다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class IntakeTodayController {
  constructor(private readonly today: ReadIntakeToday, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async list(@Query(new StandardSchemaPipe(operation.querySchema)) query: IntakeTodayQuery): Promise<IntakeTodayV1Response> {
    try {
      // id는 계약이 양의 10진 문자열로 이미 검증했다. Number를 거치지 않고 bigint로 닫는다(ADR 0018).
      const result = await this.runner.run(this.today.execute({
        kind: query.kind,
        sidoId: query.sido === undefined ? null : BigInt(query.sido),
        // 공고지역 `sido`와 다른 체계(참가제한지역)다. 목록은 화면이 보낸다 — 서버가 계정에서 지역을 읽지 않아 응답은 공개 사실로 남는다.
        eligibilityAreaIds: query.eligibilityArea === undefined ? null : query.eligibilityArea.map((id) => BigInt(id)),
        runId: query.runId ?? null,
        cursor: query.cursor === undefined ? null : BigInt(query.cursor),
        include: {
          recent: query.include?.includes("recent") === true,
          winners: query.include?.includes("winners") === true,
          itemCounts: query.include?.includes("item-counts") === true,
        },
        // 갈래·최근 목록과의 짝은 계약이 이미 검사했다(새 공고 갈래의 `include=recent`에서만 온다).
        filter: { items: query.items ?? null, itemUnknown: query.itemUnknown ?? null, searchText: query.q ?? null },
      }));
      return toIntakeTodayResponse(result, query.include?.includes("item") === true);
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
