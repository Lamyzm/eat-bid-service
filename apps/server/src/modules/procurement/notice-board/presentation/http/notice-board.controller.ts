/**
 * @module 책임: 넣을 공고의 계정 응답 네 operation — 보이는 쪽 값(`getMyNoticeValues`), 값이 있는지(`listMyNoticeValueStates`), 최근 넣은
 * 지역(`listMyRecentBidAreas`), 개찰 전 넣은 공고(`listMyEnteredAuctions`) — 의 세션 인가·입력·응답과 application 실패(남의 사업장 403·의존성 503)를 HTTP로 잇는다(#1246·#1334).
 */
import { Controller, ForbiddenException, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myEnteredAuctionsV1Operations,
  myNoticeValueStatesV1Operations,
  myNoticeValuesV1Operations,
  myRecentBidAreasV1Operations,
  type MyEnteredAuctionsQuery,
  type MyEnteredAuctionsV1Response,
  type MyNoticeValueStatesQuery,
  type MyNoticeValueStatesV1Response,
  type MyNoticeValuesQuery,
  type MyNoticeValuesV1Response,
  type MyRecentBidAreasQuery,
  type MyRecentBidAreasV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { GetMyNoticeValues } from "../../application/get-my-notice-values";
import { ListMyEnteredAuctions } from "../../application/list-my-entered-auctions";
import { ListMyRecentBidAreas } from "../../application/list-my-recent-bid-areas";
import { toMyEnteredAuctionsResponse } from "./entered-auctions.presenter";
import { toMyNoticeValuesResponse, toMyNoticeValueStatesResponse, toMyRecentBidAreasResponse } from "./notice-values.presenter";

const values = myNoticeValuesV1Operations.getMyNoticeValues;
const states = myNoticeValueStatesV1Operations.listMyNoticeValueStates;
const areas = myRecentBidAreasV1Operations.listMyRecentBidAreas;
const entered = myEnteredAuctionsV1Operations.listMyEnteredAuctions;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/** id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다. */
function ids(values: readonly string[] | undefined): bigint[] | null {
  return values === undefined ? null : [...new Set(values.map((value) => BigInt(value)))];
}

/**
 * 값은 이용권에 걸리지만 그 판정은 use case가 공고마다 하므로 guard는 app 계정(principal)까지만 묻는다 — 넣을 공고·장부와 같다. 네 operation은
 * 같은 resource(`me`)라 한 class에 둔다: guard를 한쪽만 바꾸는 일이 생기지 않는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: values.controllerPath, version: values.version ?? VERSION_NEUTRAL })
export class NoticeBoardController {
  constructor(
    private readonly getValues: GetMyNoticeValues,
    private readonly listAreas: ListMyRecentBidAreas,
    private readonly listEntered: ListMyEnteredAuctions,
    private readonly runner: EffectRunner,
  ) {}

  @Get(values.handlerPath)
  @ApiOperation({ operationId: values.operationId, summary: values.summary })
  @ApiResponse({ status: 200, description: values.successResponses[200].description })
  @ApiResponse({ status: 400, description: values.problemResponses[400].description })
  @ApiResponse({ status: 401, description: values.problemResponses[401].description })
  @ApiResponse({ status: 403, description: values.problemResponses[403].description })
  @ApiResponse({ status: 500, description: values.problemResponses[500].description })
  @ApiResponse({ status: 503, description: values.problemResponses[503].description })
  @ResponseSchema(values.successResponses[200].schema)
  async values(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(values.querySchema)) query: MyNoticeValuesQuery,
  ): Promise<MyNoticeValuesV1Response> {
    try {
      return toMyNoticeValuesResponse(await this.runner.run(this.getValues.execute({
        principal,
        auctionAttemptIds: ids(query.ids) ?? [],
        businessIds: ids(query.businessId),
        includeValueModels: query.include?.includes("value-models") === true,
        shown: "values",
      })), query.include?.includes("not-opened") === true);
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(states.handlerPath)
  @ApiOperation({ operationId: states.operationId, summary: states.summary })
  @ApiResponse({ status: 200, description: states.successResponses[200].description })
  @ApiResponse({ status: 400, description: states.problemResponses[400].description })
  @ApiResponse({ status: 401, description: states.problemResponses[401].description })
  @ApiResponse({ status: 403, description: states.problemResponses[403].description })
  @ApiResponse({ status: 500, description: states.problemResponses[500].description })
  @ApiResponse({ status: 503, description: states.problemResponses[503].description })
  @ResponseSchema(states.successResponses[200].schema)
  async valueStates(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(states.querySchema)) query: MyNoticeValueStatesQuery,
  ): Promise<MyNoticeValueStatesV1Response> {
    try {
      return toMyNoticeValueStatesResponse(await this.runner.run(this.getValues.execute({
        principal,
        auctionAttemptIds: ids(query.ids) ?? [],
        businessIds: ids(query.businessId),
        includeValueModels: false,
        shown: "states",
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(areas.handlerPath)
  @ApiOperation({ operationId: areas.operationId, summary: areas.summary })
  @ApiResponse({ status: 200, description: areas.successResponses[200].description })
  @ApiResponse({ status: 400, description: areas.problemResponses[400].description })
  @ApiResponse({ status: 401, description: areas.problemResponses[401].description })
  @ApiResponse({ status: 403, description: areas.problemResponses[403].description })
  @ApiResponse({ status: 500, description: areas.problemResponses[500].description })
  @ApiResponse({ status: 503, description: areas.problemResponses[503].description })
  @ResponseSchema(areas.successResponses[200].schema)
  async recentAreas(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(areas.querySchema)) query: MyRecentBidAreasQuery,
  ): Promise<MyRecentBidAreasV1Response> {
    try {
      return toMyRecentBidAreasResponse(await this.runner.run(this.listAreas.execute({
        workspaceId: principal.workspace.workspaceId,
        businessIds: ids(query.businessId),
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(entered.handlerPath)
  @ApiOperation({ operationId: entered.operationId, summary: entered.summary })
  @ApiResponse({ status: 200, description: entered.successResponses[200].description })
  @ApiResponse({ status: 400, description: entered.problemResponses[400].description })
  @ApiResponse({ status: 401, description: entered.problemResponses[401].description })
  @ApiResponse({ status: 403, description: entered.problemResponses[403].description })
  @ApiResponse({ status: 500, description: entered.problemResponses[500].description })
  @ApiResponse({ status: 503, description: entered.problemResponses[503].description })
  @ResponseSchema(entered.successResponses[200].schema)
  async enteredAuctions(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(entered.querySchema)) query: MyEnteredAuctionsQuery,
  ): Promise<MyEnteredAuctionsV1Response> {
    try {
      return toMyEnteredAuctionsResponse(await this.runner.run(this.listEntered.execute({
        workspaceId: principal.workspace.workspaceId,
        businessIds: ids(query.businessId),
      })), query.include?.includes("amounts") === true);
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
