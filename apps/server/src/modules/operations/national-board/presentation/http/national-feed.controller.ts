/** @module 책임: 오늘 전국 소식 목록 HTTP 계약(`listIntakeFeed`)을 로그인 인가·query·use case·공개 응답과 실패(503)로 잇는다(#1182). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { instantCodec, intakeFeedV1Operations, type IntakeFeedQuery, type IntakeFeedV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { NationalBoardUnavailable } from "../../application/national-day";
import { ReadNationalFeed, type NationalFeedInput, type NationalFeedPick } from "../../application/read-national-feed";
import { toIntakeFeedResponse } from "./national-board.presenter";

const operation = intakeFeedV1Operations.listIntakeFeed;

/** `group`은 갈래와 함께만, `before`와 `after`는 서로 다른 읽기에서만 온다. 그 짝은 계약이 이미 검사했다. */
function pickOf({ kind, before, group, after }: IntakeFeedQuery): NationalFeedPick {
  if (group === undefined || kind === undefined) return { kind: "page", before: before === undefined ? null : z.decode(instantCodec, before) };
  return { kind: "group", group: { kind, arrivedAt: z.decode(instantCodec, group), after: after === undefined ? null : BigInt(after) } };
}

/** id는 계약이 양의 10진 문자열로 검증했다. Number를 거치지 않고 bigint로 닫는다(ADR 0018). */
function inputOf(query: IntakeFeedQuery): NationalFeedInput {
  return {
    filter: {
      kind: query.kind ?? null,
      sidoId: query.sido === undefined ? null : BigInt(query.sido),
      sigunguIds: query.sigungu === undefined ? null : query.sigungu.map((id) => BigInt(id)),
    },
    pick: pickOf(query),
  };
}

/** 계정과 무관한 공개 사실이라 이용권을 묻지 않는다. 오늘 수집과 같은 `provider_session` 요구 수준이다(ADR 0032). */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class NationalFeedController {
  constructor(private readonly feed: ReadNationalFeed, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async list(@Query(new StandardSchemaPipe(operation.querySchema)) query: IntakeFeedQuery): Promise<IntakeFeedV1Response> {
    try {
      return toIntakeFeedResponse(await this.runner.run(this.feed.execute(inputOf(query))), { collected: query.include?.includes("collected") === true });
    } catch (error) {
      if (error instanceof NationalBoardUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
