/**
 * @module 책임: 심화 분석 지역 operation 일곱(공개 다섯·계정 둘)의 인가·입력 변환·응답과 application 실패(없는 지역 404·의존성 503)를 HTTP로 잇는다.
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
  areaMarketV1Operations,
  myAreasV1Operations,
  type AreaConditionsQuery,
  type AreaDistributionQuery,
  type AreaDistributionV1Response,
  type AreaOrganizationsV1Response,
  type AreaSummaryV1Response,
  type AreaWinnersV1Response,
  type MyAreaRecordV1Response,
  type MyAreasOverviewQuery,
  type MyAreasOverviewV1Response,
  type NationalAreasQuery,
  type NationalAreasV1Response,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal } from "@eatbid/domain";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard, ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AreaMarket, AreaMarketAreaNotFound } from "../../application/area-market";
import { baseAmountBandOf } from "../../application/area-market-figure";
import { MyAreaMarket } from "../../application/area-market-mine";
import type { AreaConditions } from "../../application/area-market-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import {
  toAreaDistributionResponse,
  toAreaOrganizationsResponse,
  toAreaSummaryResponse,
  toAreaWinnersResponse,
  toMyAreaRecordResponse,
  toMyAreasOverviewResponse,
  toNationalAreasResponse,
} from "./area-market.presenter";

const national = areaMarketV1Operations.getNationalAreas;
const summary = areaMarketV1Operations.getAreaSummary;
const distribution = areaMarketV1Operations.getAreaDistribution;
const organizations = areaMarketV1Operations.listAreaOrganizations;
const winners = areaMarketV1Operations.listAreaWinners;
const overview = myAreasV1Operations.getMyAreasOverview;
const record = myAreasV1Operations.getMyAreaRecord;

/** 계약이 숫자 id·소수 셋째 자리를 강제했다. 여기서 실패하면 계약과 도메인이 갈라진 결함이다. */
function conditionsOf(query: Partial<Pick<AreaConditionsQuery, "awardMethod" | "floorRate" | "item" | "baseAmountBand">>): AreaConditions {
  return {
    awardMethodId: query.awardMethod === undefined ? null : BigInt(query.awardMethod),
    floorRate: query.floorRate === undefined ? null : bidRate(canonicalDecimal(query.floorRate, 3)),
    itemId: query.item === undefined ? null : BigInt(query.item),
    baseAmountBand: query.baseAmountBand === undefined ? null : baseAmountBandOf(query.baseAmountBand),
  };
}

async function answer<Result>(runner: EffectRunner, effect: Effect.Effect<Result, unknown>): Promise<Result> {
  try {
    return await runner.run(effect);
  } catch (error) {
    if (error instanceof AreaMarketAreaNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
    if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
    throw error;
  }
}

const areaParam = new StandardSchemaPipe(summary.pathSchema.shape.eligibilityAreaId);

/**
 * 공개 낙찰 사실이라 로그인만 묻는다(하한선 자리·지역 낙찰 점과 같은 경계). class에 guard를 붙여 새 handler가 decorator를 빠뜨려 조용히
 * 공개되지 않게 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: summary.controllerPath, version: summary.version ?? VERSION_NEUTRAL })
export class AreaMarketController {
  constructor(private readonly market: AreaMarket, private readonly runner: EffectRunner) {}

  @Get(national.handlerPath)
  @ApiOperation({ operationId: national.operationId, summary: national.summary })
  @ApiResponse({ status: 200, description: national.successResponses[200].description })
  @ApiResponse({ status: 400, description: national.problemResponses[400].description })
  @ApiResponse({ status: 401, description: national.problemResponses[401].description })
  @ApiResponse({ status: 500, description: national.problemResponses[500].description })
  @ApiResponse({ status: 503, description: national.problemResponses[503].description })
  @ResponseSchema(national.successResponses[200].schema)
  async national(@Query(new StandardSchemaPipe(national.querySchema)) query: NationalAreasQuery): Promise<NationalAreasV1Response> {
    return toNationalAreasResponse(
      await answer(this.runner, this.market.national({ period: query.period, conditions: conditionsOf(query) })),
      query.include === "awarded",
    );
  }

  @Get(summary.handlerPath)
  @ApiOperation({ operationId: summary.operationId, summary: summary.summary })
  @ApiResponse({ status: 200, description: summary.successResponses[200].description })
  @ApiResponse({ status: 400, description: summary.problemResponses[400].description })
  @ApiResponse({ status: 401, description: summary.problemResponses[401].description })
  @ApiResponse({ status: 404, description: summary.problemResponses[404].description })
  @ApiResponse({ status: 500, description: summary.problemResponses[500].description })
  @ApiResponse({ status: 503, description: summary.problemResponses[503].description })
  @ResponseSchema(summary.successResponses[200].schema)
  async summary(
    @Param("eligibilityAreaId", areaParam) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(summary.querySchema)) query: AreaConditionsQuery,
  ): Promise<AreaSummaryV1Response> {
    return toAreaSummaryResponse(await answer(this.runner, this.market.summary(inputOf(eligibilityAreaId, query))));
  }

  @Get(distribution.handlerPath)
  @ApiOperation({ operationId: distribution.operationId, summary: distribution.summary })
  @ApiResponse({ status: 200, description: distribution.successResponses[200].description })
  @ApiResponse({ status: 400, description: distribution.problemResponses[400].description })
  @ApiResponse({ status: 401, description: distribution.problemResponses[401].description })
  @ApiResponse({ status: 404, description: distribution.problemResponses[404].description })
  @ApiResponse({ status: 500, description: distribution.problemResponses[500].description })
  @ApiResponse({ status: 503, description: distribution.problemResponses[503].description })
  @ResponseSchema(distribution.successResponses[200].schema)
  async distribution(
    @Param("eligibilityAreaId", areaParam) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(distribution.querySchema)) query: AreaDistributionQuery,
  ): Promise<AreaDistributionV1Response> {
    return toAreaDistributionResponse(await answer(
      this.runner,
      this.market.distribution(inputOf(eligibilityAreaId, query), query.bins === "fine" ? "fine" : "standard"),
    ));
  }

  @Get(organizations.handlerPath)
  @ApiOperation({ operationId: organizations.operationId, summary: organizations.summary })
  @ApiResponse({ status: 200, description: organizations.successResponses[200].description })
  @ApiResponse({ status: 400, description: organizations.problemResponses[400].description })
  @ApiResponse({ status: 401, description: organizations.problemResponses[401].description })
  @ApiResponse({ status: 404, description: organizations.problemResponses[404].description })
  @ApiResponse({ status: 500, description: organizations.problemResponses[500].description })
  @ApiResponse({ status: 503, description: organizations.problemResponses[503].description })
  @ResponseSchema(organizations.successResponses[200].schema)
  async organizations(
    @Param("eligibilityAreaId", areaParam) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(organizations.querySchema)) query: AreaConditionsQuery,
  ): Promise<AreaOrganizationsV1Response> {
    return toAreaOrganizationsResponse(await answer(this.runner, this.market.organizations(inputOf(eligibilityAreaId, query))));
  }

  @Get(winners.handlerPath)
  @ApiOperation({ operationId: winners.operationId, summary: winners.summary })
  @ApiResponse({ status: 200, description: winners.successResponses[200].description })
  @ApiResponse({ status: 400, description: winners.problemResponses[400].description })
  @ApiResponse({ status: 401, description: winners.problemResponses[401].description })
  @ApiResponse({ status: 404, description: winners.problemResponses[404].description })
  @ApiResponse({ status: 500, description: winners.problemResponses[500].description })
  @ApiResponse({ status: 503, description: winners.problemResponses[503].description })
  @ResponseSchema(winners.successResponses[200].schema)
  async winners(
    @Param("eligibilityAreaId", areaParam) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(winners.querySchema)) query: AreaConditionsQuery,
  ): Promise<AreaWinnersV1Response> {
    return toAreaWinnersResponse(await answer(this.runner, this.market.winners(inputOf(eligibilityAreaId, query))));
  }
}

function inputOf(eligibilityAreaId: string, query: AreaConditionsQuery) {
  return { eligibilityAreaId: BigInt(eligibilityAreaId), period: query.period, conditions: conditionsOf(query) };
}

/** eatbid 값은 싣지 않으므로 app 계정까지만 묻는다. 사업장은 세션의 워크스페이스에서만 고른다 — 화면이 사업장 id를 보내지 않는다. */
@UseGuards(PrincipalGuard)
@Controller({ path: overview.controllerPath, version: overview.version ?? VERSION_NEUTRAL })
export class MyAreasController {
  constructor(private readonly mine: MyAreaMarket, private readonly runner: EffectRunner) {}

  @Get(overview.handlerPath)
  @ApiOperation({ operationId: overview.operationId, summary: overview.summary })
  @ApiResponse({ status: 200, description: overview.successResponses[200].description })
  @ApiResponse({ status: 400, description: overview.problemResponses[400].description })
  @ApiResponse({ status: 401, description: overview.problemResponses[401].description })
  @ApiResponse({ status: 500, description: overview.problemResponses[500].description })
  @ApiResponse({ status: 503, description: overview.problemResponses[503].description })
  @ResponseSchema(overview.successResponses[200].schema)
  async overview(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(overview.querySchema)) query: MyAreasOverviewQuery,
  ): Promise<MyAreasOverviewV1Response> {
    return toMyAreasOverviewResponse(await answer(this.runner, this.mine.overview({ workspaceId: principal.workspace.workspaceId, period: query.period })));
  }

  @Get(record.handlerPath)
  @ApiOperation({ operationId: record.operationId, summary: record.summary })
  @ApiResponse({ status: 200, description: record.successResponses[200].description })
  @ApiResponse({ status: 400, description: record.problemResponses[400].description })
  @ApiResponse({ status: 401, description: record.problemResponses[401].description })
  @ApiResponse({ status: 404, description: record.problemResponses[404].description })
  @ApiResponse({ status: 500, description: record.problemResponses[500].description })
  @ApiResponse({ status: 503, description: record.problemResponses[503].description })
  @ResponseSchema(record.successResponses[200].schema)
  async record(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("eligibilityAreaId", new StandardSchemaPipe(record.pathSchema.shape.eligibilityAreaId)) eligibilityAreaId: string,
    @Query(new StandardSchemaPipe(record.querySchema)) query: AreaConditionsQuery,
  ): Promise<MyAreaRecordV1Response> {
    return toMyAreaRecordResponse(await answer(this.runner, this.mine.record({
      ...inputOf(eligibilityAreaId, query), workspaceId: principal.workspace.workspaceId,
    })));
  }
}
