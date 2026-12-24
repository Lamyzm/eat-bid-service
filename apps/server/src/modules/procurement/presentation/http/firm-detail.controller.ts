/**
 * @module 책임: 업체 상세·업체 찾기 operation 셋(이름 검색, 머리·요약, 넣은 공고)의 계정 인가·입력 변환·응답과 application 실패(없는 업체
 * 404·잘못된 커서 400·낡은 커서 409·검색 한도 429·의존성 503)를 HTTP로 잇는다.
 */
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  FIRM_SEARCH_PAGE_SIZE,
  firmV1Operations,
  type FirmBidsQuery,
  type FirmBidsV1Response,
  type FirmProfileQuery,
  type FirmProfileV1Response,
  type FirmScopeQuery,
  type FirmSearchQuery,
  type FirmSearchV1Response,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal } from "@eatbid/domain";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetFirmDetail, type FirmScopeInput } from "../../application/firm-detail";
import { FirmCursorStale, FirmNotFound, FirmQueryInvalid, FirmSearchQuotaExceeded } from "../../application/firm-failures";
import { SearchFirms } from "../../application/search-firms";
import { toFirmBidsResponse, toFirmProfileResponse, toFirmSearchResponse } from "./firm-detail.presenter";

const search = firmV1Operations.searchFirms;
const profile = firmV1Operations.getFirmProfile;
const bids = firmV1Operations.listFirmBids;

function httpFailure(error: unknown): unknown {
  if (error instanceof FirmNotFound) return new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof FirmQueryInvalid) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof FirmCursorStale) return new ConflictException({ code: "CONFLICT" });
  if (error instanceof FirmSearchQuotaExceeded) return new HttpException({ code: "RATE_LIMITED" }, HttpStatus.TOO_MANY_REQUESTS);
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

function scopeOf(query: FirmScopeQuery): FirmScopeInput {
  return {
    period: query.period ?? null,
    awardMethodId: query.awardMethod === undefined ? null : BigInt(query.awardMethod),
    // 계약이 소수 셋째 자리를 강제했다. 여기서 실패하면 계약과 도메인이 갈라진 결함이다.
    floorRate: query.floorRate === undefined ? null : bidRate(canonicalDecimal(query.floorRate, 3)),
  };
}

/**
 * 다른 업체의 이력이라 계정까지 묻고 이용권 판정은 use case가 한다(ADR 0099 결정 6). class에 guard를 붙여 새 handler가 decorator를 빠뜨려
 * 조용히 공개되지 않게 한다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: profile.controllerPath, version: profile.version ?? VERSION_NEUTRAL })
export class FirmDetailController {
  constructor(
    private readonly detail: GetFirmDetail,
    private readonly searchFirmsUseCase: SearchFirms,
    private readonly runner: EffectRunner,
  ) {}

  @Get(search.handlerPath)
  @ApiOperation({ operationId: search.operationId, summary: search.summary })
  @ApiResponse({ status: 200, description: search.successResponses[200].description })
  @ApiResponse({ status: 400, description: search.problemResponses[400].description })
  @ApiResponse({ status: 401, description: search.problemResponses[401].description })
  @ApiResponse({ status: 403, description: search.problemResponses[403].description })
  @ApiResponse({ status: 429, description: search.problemResponses[429].description })
  @ApiResponse({ status: 500, description: search.problemResponses[500].description })
  @ApiResponse({ status: 503, description: search.problemResponses[503].description })
  @ResponseSchema(search.successResponses[200].schema)
  async searchFirms(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(search.querySchema)) query: FirmSearchQuery,
  ): Promise<FirmSearchV1Response> {
    try {
      return toFirmSearchResponse(await this.runner.run(this.searchFirmsUseCase.execute({
        workspaceId: principal.workspace.workspaceId,
        principalId: principal.principalId,
        text: query.q,
        afterSupplierPartyId: query.cursor === undefined ? null : BigInt(query.cursor),
        limit: FIRM_SEARCH_PAGE_SIZE,
        includeMainArea: query.include?.includes("main-area") === true,
      })), { includeCollected: query.include?.includes("collected") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(profile.handlerPath)
  @ApiOperation({ operationId: profile.operationId, summary: profile.summary })
  @ApiResponse({ status: 200, description: profile.successResponses[200].description })
  @ApiResponse({ status: 400, description: profile.problemResponses[400].description })
  @ApiResponse({ status: 401, description: profile.problemResponses[401].description })
  @ApiResponse({ status: 403, description: profile.problemResponses[403].description })
  @ApiResponse({ status: 404, description: profile.problemResponses[404].description })
  @ApiResponse({ status: 500, description: profile.problemResponses[500].description })
  @ApiResponse({ status: 503, description: profile.problemResponses[503].description })
  @ResponseSchema(profile.successResponses[200].schema)
  async getProfile(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("supplierPartyId", new StandardSchemaPipe(profile.pathSchema.shape.supplierPartyId)) supplierPartyId: string,
    @Query(new StandardSchemaPipe(profile.querySchema)) query: FirmProfileQuery,
  ): Promise<FirmProfileV1Response> {
    try {
      return toFirmProfileResponse(await this.runner.run(this.detail.profile({
        workspaceId: principal.workspace.workspaceId,
        supplierPartyId: BigInt(supplierPartyId),
        scope: scopeOf(query),
        mostEnteredByDefault: query.bundle === "most-entered",
      })), {
        includeTopDetails: query.include?.includes("top-details") === true,
        includeCollected: query.include?.includes("collected") === true,
      });
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(bids.handlerPath)
  @ApiOperation({ operationId: bids.operationId, summary: bids.summary })
  @ApiResponse({ status: 200, description: bids.successResponses[200].description })
  @ApiResponse({ status: 400, description: bids.problemResponses[400].description })
  @ApiResponse({ status: 401, description: bids.problemResponses[401].description })
  @ApiResponse({ status: 403, description: bids.problemResponses[403].description })
  @ApiResponse({ status: 404, description: bids.problemResponses[404].description })
  @ApiResponse({ status: 409, description: bids.problemResponses[409].description })
  @ApiResponse({ status: 500, description: bids.problemResponses[500].description })
  @ApiResponse({ status: 503, description: bids.problemResponses[503].description })
  @ResponseSchema(bids.successResponses[200].schema)
  async listBids(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("supplierPartyId", new StandardSchemaPipe(bids.pathSchema.shape.supplierPartyId)) supplierPartyId: string,
    @Query(new StandardSchemaPipe(bids.querySchema)) query: FirmBidsQuery,
  ): Promise<FirmBidsV1Response> {
    try {
      return toFirmBidsResponse(await this.runner.run(this.detail.bids({
        workspaceId: principal.workspace.workspaceId,
        supplierPartyId: BigInt(supplierPartyId),
        scope: { ...scopeOf(query), period: query.period },
        awardedOnly: query.result === "awarded",
        organizationId: query.organization === undefined ? null : BigInt(query.organization),
        cursor: query.cursor === undefined
          ? null
          : { auctionAttemptId: BigInt(query.cursor), buildId: query.build === undefined ? null : BigInt(query.build) },
        limit: query.limit,
      })), { includeCollected: query.include?.includes("collected") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
