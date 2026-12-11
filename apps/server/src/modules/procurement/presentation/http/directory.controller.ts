/** @module 책임: 머리 검색 HTTP 계약을 검색 use case와 공개 응답으로 잇는다(#321). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  directoryV1Operations,
  type SearchDirectoryQuery,
  type SearchDirectoryV1Response,
} from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { SearchDirectory } from "../../application/search-directory";
import { toSearchDirectoryResponse } from "./directory.presenter";

const search = directoryV1Operations.searchDirectory;

/**
 * 검색 결과는 워크스페이스 자료가 아니라 eaT 공개 사실(기관 이름·열린 공고·지역 회차 수·공고번호)이라 세션만 요구한다. 참가제한지역 목록과
 * 같은 게이트다. 값·분석은 이 응답에 없고, 결과 줄이 여는 화면이 자기 권한을 따진다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: search.controllerPath, version: search.version ?? VERSION_NEUTRAL })
export class DirectoryController {
  constructor(private readonly searchDirectory: SearchDirectory, private readonly effectRunner: EffectRunner) {}

  @Get(search.handlerPath)
  @ApiOperation({ operationId: search.operationId, summary: search.summary })
  @ApiResponse({ status: 200, description: search.successResponses[200].description })
  @ApiResponse({ status: 400, description: search.problemResponses[400].description })
  @ApiResponse({ status: 401, description: search.problemResponses[401].description })
  @ApiResponse({ status: 503, description: search.problemResponses[503].description })
  @ResponseSchema(search.successResponses[200].schema)
  async search(
    @Query(new StandardSchemaPipe(search.querySchema)) query: SearchDirectoryQuery,
  ): Promise<SearchDirectoryV1Response> {
    try {
      return toSearchDirectoryResponse(
        await this.effectRunner.run(this.searchDirectory.execute({ q: query.q, kind: query.kind ?? null })),
      );
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
