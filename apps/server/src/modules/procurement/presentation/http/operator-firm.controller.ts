/** @module 책임: 운영자 업체 검색·최근 본 업체 목록·고른 업체 남기기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(#251). */
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmV1Operations,
  type OperatorFirmSearchQuery,
  type OperatorFirmSearchV1Response,
  type OperatorRecentFirmsV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import {
  ListOperatorRecentFirms,
  OperatorFirmNotFound,
  RecordOperatorRecentFirm,
  SearchOperatorFirms,
} from "../../application/operator-firms";
import { toOperatorFirmSearchResponse, toOperatorRecentFirmsResponse } from "./operator-firm.presenter";

const search = operatorFirmV1Operations.searchOperatorFirms;
const recent = operatorFirmV1Operations.listOperatorRecentFirms;
const record = operatorFirmV1Operations.recordOperatorRecentFirm;

function translate(error: unknown): never {
  if (error instanceof OperatorFirmNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 남의 업체를 이름·번호로 찾아 그 시장을 펼치는 도구라 손님에게 열면 다른 업체의 투찰 지역과 활동량이 보인다.
 * 최근 본 업체의 주인은 guard가 해소한 principal이다 — 요청으로 받지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: search.controllerPath, version: search.version ?? VERSION_NEUTRAL })
export class OperatorFirmController {
  constructor(
    private readonly searchFirms: SearchOperatorFirms,
    private readonly listRecent: ListOperatorRecentFirms,
    private readonly recordRecent: RecordOperatorRecentFirm,
    private readonly runner: EffectRunner,
  ) {}

  @Get(search.handlerPath)
  @ApiOperation({ operationId: search.operationId, summary: search.summary })
  @ApiResponse({ status: 200, description: search.successResponses[200].description })
  @ApiResponse({ status: 400, description: search.problemResponses[400].description })
  @ApiResponse({ status: 401, description: search.problemResponses[401].description })
  @ApiResponse({ status: 403, description: search.problemResponses[403].description })
  @ApiResponse({ status: 500, description: search.problemResponses[500].description })
  @ApiResponse({ status: 503, description: search.problemResponses[503].description })
  @ResponseSchema(search.successResponses[200].schema)
  async search(
    @Query(new StandardSchemaPipe(search.querySchema)) query: OperatorFirmSearchQuery,
  ): Promise<OperatorFirmSearchV1Response> {
    try {
      return toOperatorFirmSearchResponse(await this.runner.run(this.searchFirms.execute({ q: query.q })));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(recent.handlerPath)
  @ApiOperation({ operationId: recent.operationId, summary: recent.summary })
  @ApiResponse({ status: 200, description: recent.successResponses[200].description })
  @ApiResponse({ status: 401, description: recent.problemResponses[401].description })
  @ApiResponse({ status: 403, description: recent.problemResponses[403].description })
  @ApiResponse({ status: 500, description: recent.problemResponses[500].description })
  @ApiResponse({ status: 503, description: recent.problemResponses[503].description })
  @ResponseSchema(recent.successResponses[200].schema)
  async listRecentFirms(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<OperatorRecentFirmsV1Response> {
    try {
      return toOperatorRecentFirmsResponse(await this.runner.run(this.listRecent.execute({ principalId: principal.principalId })));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(record.handlerPath)
  @ApiOperation({ operationId: record.operationId, summary: record.summary })
  @ApiResponse({ status: 200, description: record.successResponses[200].description })
  @ApiResponse({ status: 400, description: record.problemResponses[400].description })
  @ApiResponse({ status: 401, description: record.problemResponses[401].description })
  @ApiResponse({ status: 403, description: record.problemResponses[403].description })
  @ApiResponse({ status: 404, description: record.problemResponses[404].description })
  @ApiResponse({ status: 500, description: record.problemResponses[500].description })
  @ApiResponse({ status: 503, description: record.problemResponses[503].description })
  @ResponseSchema(record.successResponses[200].schema)
  async recordRecentFirm(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("supplierPartyId", new StandardSchemaPipe(record.pathSchema.shape.supplierPartyId)) rawId: string,
  ): Promise<OperatorRecentFirmsV1Response> {
    let supplierPartyId: bigint;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      supplierPartyId = BigInt(rawId);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toOperatorRecentFirmsResponse(await this.runner.run(this.recordRecent.execute({
        principalId: principal.principalId,
        supplierPartyId,
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
