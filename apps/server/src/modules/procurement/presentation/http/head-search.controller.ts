/**
 * @module 책임: 머리 찾기 operation(`search`, #938)의 로그인 인가·검색어 변환·응답과 의존성 실패(503)를 HTTP로 잇는다.
 */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { searchV1Operations, type HeadSearchQuery, type HeadSearchV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { SearchHead } from "../../application/head-search";
import { toHeadSearchResponse } from "./head-search.presenter";

const search = searchV1Operations.search;

/**
 * eaT가 공개한 지역 코드·구매기관·공고번호만 찾으므로 학교 상세와 같이 로그인만 묻는다. class에 guard를 붙여 새 handler가 decorator를 빠뜨려
 * 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: search.controllerPath, version: search.version ?? VERSION_NEUTRAL })
export class HeadSearchController {
  constructor(private readonly searchHead: SearchHead, private readonly runner: EffectRunner) {}

  @Get(search.handlerPath)
  @ApiOperation({ operationId: search.operationId, summary: search.summary })
  @ApiResponse({ status: 200, description: search.successResponses[200].description })
  @ApiResponse({ status: 400, description: search.problemResponses[400].description })
  @ApiResponse({ status: 401, description: search.problemResponses[401].description })
  @ApiResponse({ status: 500, description: search.problemResponses[500].description })
  @ApiResponse({ status: 503, description: search.problemResponses[503].description })
  @ResponseSchema(search.successResponses[200].schema)
  async search(@Query(new StandardSchemaPipe(search.querySchema)) query: HeadSearchQuery): Promise<HeadSearchV1Response> {
    try {
      return toHeadSearchResponse(await this.runner.run(this.searchHead.execute(query.q)));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
