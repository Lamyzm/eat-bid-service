/**
 * @module 책임: 머리 찾기 operation(`search`, #938)의 로그인 인가·검색어 변환·opt-in 업체 묶음(#1005)의 계정 해소·응답과 의존성 실패(503)를
 * HTTP로 잇는다.
 */
import {
  Controller,
  Get,
  Inject,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { HEAD_SEARCH_GROUP_LIMIT, searchV1Operations, type HeadSearchQuery, type HeadSearchV1Response } from "@eatbid/contracts";

import { AUTH_TOKENS } from "../../../../platform/auth/auth.tokens";
import { ENVIRONMENT } from "../../../../platform/config/config.module";
import type { Environment } from "../../../../platform/config/environment";
import type { PrincipalReader, ResolvedPrincipal } from "../../../../platform/auth/principal-reader";

import { ProviderSessionGuard, readAuthenticatedSubject } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { Gated } from "../../application/firm-failures";
import { SearchHead } from "../../application/head-search";
import { SearchFirms, type FirmSearchPreviewRecord } from "../../application/search-firms";
import { toHeadSearchResponse } from "./head-search.presenter";

const search = searchV1Operations.search;

/**
 * eaT가 공개한 지역 코드·구매기관·공고번호만 찾으므로 학교 상세와 같이 로그인만 묻는다. class에 guard를 붙여 새 handler가 decorator를 빠뜨려
 * 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: search.controllerPath, version: search.version ?? VERSION_NEUTRAL })
export class HeadSearchController {
  constructor(
    private readonly searchHead: SearchHead,
    private readonly searchFirms: SearchFirms,
    @Inject(AUTH_TOKENS.principalReader) private readonly principals: PrincipalReader,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly runner: EffectRunner,
  ) {}

  /**
   * 업체 묶음은 다른 업체의 이름이라 계정과 이용권까지 묻는다(ADR 0099 결정 6). 지역·학교만 찾는 요청에 계정 조회 한 번을 더하지 않으려고
   * guard를 올리지 않고 `include=firms`일 때만 여기서 세션 주체를 계정으로 푼다. 업체 화면 스위치가 꺼졌거나 계정 초기화 전이면 업체 묶음만
   * 빼고(key 없음) 지역·학교·공고 묶음은 그대로 낸다 — 업체를 못 찾는 일로 머리 찾기 전체를 잃지 않게 한다.
   */
  private async firmsFor(request: unknown, text: string): Promise<Gated<FirmSearchPreviewRecord> | null> {
    if (!this.environment.firmPagesOpen) return null;
    const subject = readAuthenticatedSubject(request);
    let principal: ResolvedPrincipal | null;
    try {
      principal = await this.principals.findBySubject(subject.subject);
    } catch (error) {
      throw new ProcurementDependencyUnavailable(error);
    }
    if (principal === null) return null;
    return await this.runner.run(this.searchFirms.preview({
      workspaceId: principal.workspace.workspaceId,
      text,
      limit: HEAD_SEARCH_GROUP_LIMIT,
    }));
  }

  @Get(search.handlerPath)
  @ApiOperation({ operationId: search.operationId, summary: search.summary })
  @ApiResponse({ status: 200, description: search.successResponses[200].description })
  @ApiResponse({ status: 400, description: search.problemResponses[400].description })
  @ApiResponse({ status: 401, description: search.problemResponses[401].description })
  @ApiResponse({ status: 500, description: search.problemResponses[500].description })
  @ApiResponse({ status: 503, description: search.problemResponses[503].description })
  @ResponseSchema(search.successResponses[200].schema)
  async search(
    @Req() request: unknown,
    @Query(new StandardSchemaPipe(search.querySchema)) query: HeadSearchQuery,
  ): Promise<HeadSearchV1Response> {
    try {
      const [record, firms] = await Promise.all([
        this.runner.run(this.searchHead.execute(query.q)),
        query.include === "firms" ? this.firmsFor(request, query.q) : Promise.resolve(null),
      ]);
      return toHeadSearchResponse(record, firms);
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
