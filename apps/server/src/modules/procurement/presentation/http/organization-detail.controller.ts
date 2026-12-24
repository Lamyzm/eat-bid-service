/**
 * @module 책임: 학교(구매기관) 상세의 공개 operation 셋(머리·요약, 자주 넣는 업체, 지난 낙찰 점)의 로그인 인가·입력 변환·응답과 application
 * 실패(없는 기관 404·의존성 503)를 HTTP로 잇는다.
 */
import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  organizationDetailV1Operations,
  type AwardPointsQuery,
  type AwardPointsV1Response,
  type OrganizationBiddersQuery,
  type OrganizationBiddersV1Response,
  type OrganizationProfileV1Response,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw } from "@eatbid/domain";

import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { BIDDERS_DEFAULT_MONTHS, GetOrganizationDetail, ListOrganizationAwardPoints } from "../../application/organization-detail";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { itemFilterOf } from "../../shared/item-filter/presentation/http/analysis-item-filter";
import { toAwardPointsResponse } from "./award-points.presenter";
import { toOrganizationBiddersResponse, toOrganizationProfileResponse } from "./organization-detail.presenter";

const profile = organizationDetailV1Operations.getOrganizationProfile;
const bidders = organizationDetailV1Operations.listOrganizationBidders;
const awardPoints = organizationDetailV1Operations.listOrganizationAwardPoints;

function httpFailure(error: unknown): unknown {
  if (error instanceof OrganizationNotFound) return new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/**
 * eaT가 공개한 공고·명단에서 센 사실이라 로그인만 묻는다(공고 상세 지역 점·분석 조회와 같은 경계). 고객 배정은 어느 응답에도 없다. class에
 * guard를 붙여 새 handler가 decorator를 빠뜨려 조용히 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: profile.controllerPath, version: profile.version ?? VERSION_NEUTRAL })
export class OrganizationDetailController {
  constructor(
    private readonly detail: GetOrganizationDetail,
    private readonly listAwardPoints: ListOrganizationAwardPoints,
    private readonly runner: EffectRunner,
  ) {}

  @Get(profile.handlerPath)
  @ApiOperation({ operationId: profile.operationId, summary: profile.summary })
  @ApiResponse({ status: 200, description: profile.successResponses[200].description })
  @ApiResponse({ status: 400, description: profile.problemResponses[400].description })
  @ApiResponse({ status: 401, description: profile.problemResponses[401].description })
  @ApiResponse({ status: 404, description: profile.problemResponses[404].description })
  @ApiResponse({ status: 500, description: profile.problemResponses[500].description })
  @ApiResponse({ status: 503, description: profile.problemResponses[503].description })
  @ResponseSchema(profile.successResponses[200].schema)
  async getProfile(
    @Param("organizationId", new StandardSchemaPipe(profile.pathSchema.shape.organizationId)) organizationId: string,
  ): Promise<OrganizationProfileV1Response> {
    try {
      return toOrganizationProfileResponse(await this.runner.run(this.detail.profile(BigInt(organizationId))));
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(bidders.handlerPath)
  @ApiOperation({ operationId: bidders.operationId, summary: bidders.summary })
  @ApiResponse({ status: 200, description: bidders.successResponses[200].description })
  @ApiResponse({ status: 400, description: bidders.problemResponses[400].description })
  @ApiResponse({ status: 401, description: bidders.problemResponses[401].description })
  @ApiResponse({ status: 404, description: bidders.problemResponses[404].description })
  @ApiResponse({ status: 500, description: bidders.problemResponses[500].description })
  @ApiResponse({ status: 503, description: bidders.problemResponses[503].description })
  @ResponseSchema(bidders.successResponses[200].schema)
  async listBidders(
    @Param("organizationId", new StandardSchemaPipe(bidders.pathSchema.shape.organizationId)) organizationId: string,
    @Query(new StandardSchemaPipe(bidders.querySchema)) query: OrganizationBiddersQuery | undefined,
  ): Promise<OrganizationBiddersV1Response> {
    try {
      // opt-in이 없으면 옛 응답(지난 12달, 품목 전체)이다(#1245).
      return toOrganizationBiddersResponse(await this.runner.run(this.detail.bidders(
        BigInt(organizationId),
        query === undefined ? undefined : {
          months: query.period === "24m" ? 24 : BIDDERS_DEFAULT_MONTHS,
          itemFilter: itemFilterOf(query),
          floorSplit: query.include?.includes("floor-split") === true,
        },
      )), { includeCollected: query?.include?.includes("collected") === true });
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(awardPoints.handlerPath)
  @ApiOperation({ operationId: awardPoints.operationId, summary: awardPoints.summary })
  @ApiResponse({ status: 200, description: awardPoints.successResponses[200].description })
  @ApiResponse({ status: 400, description: awardPoints.problemResponses[400].description })
  @ApiResponse({ status: 401, description: awardPoints.problemResponses[401].description })
  @ApiResponse({ status: 404, description: awardPoints.problemResponses[404].description })
  @ApiResponse({ status: 500, description: awardPoints.problemResponses[500].description })
  @ApiResponse({ status: 503, description: awardPoints.problemResponses[503].description })
  @ResponseSchema(awardPoints.successResponses[200].schema)
  async listPoints(
    @Param("organizationId", new StandardSchemaPipe(awardPoints.pathSchema.shape.organizationId)) organizationId: string,
    @Query(new StandardSchemaPipe(awardPoints.querySchema)) query: AwardPointsQuery,
  ): Promise<AwardPointsV1Response> {
    try {
      return toAwardPointsResponse(await this.runner.run(this.listAwardPoints.execute({
        organizationId: BigInt(organizationId),
        period: query.period,
        // 계약이 소수 셋째·둘째 자리를 강제했다. 여기서 실패하면 계약과 도메인이 갈라진 결함이다.
        floorRate: query.floorRate === undefined ? null : bidRate(canonicalDecimal(query.floorRate, 3)),
        baseAmountNear: query.baseAmountNear === undefined ? null : krw(canonicalDecimal(query.baseAmountNear, 2)),
        off: new Set(query.off ?? []),
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
