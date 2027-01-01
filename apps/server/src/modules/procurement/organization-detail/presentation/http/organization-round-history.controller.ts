/**
 * @module 책임: 학교의 처음 회차부터의 값(`listOrganizationRoundHistory`)의 로그인 인가·입력 변환·응답과 application 실패(없는 기관 404·의존성 503)를 HTTP로
 * 잇는다(#1612).
 */
import { Controller, Get, NotFoundException, Param, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { organizationDetailV1Operations, type OrganizationRoundHistoryQuery, type OrganizationRoundHistoryV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import { itemFilterOf } from "../../../shared/item-filter/presentation/http/analysis-item-filter";
import { ListOrganizationRoundHistory } from "../../application/list-organization-round-history";
import { toOrganizationRoundHistoryResponse } from "./organization-round-history.presenter";

const history = organizationDetailV1Operations.listOrganizationRoundHistory;

/** eaT가 공개한 명단에서 센 학교의 사실이라 로그인만 묻는다. 지난 회차(`listOrganizationRounds`)와 같은 경계다. */
@UseGuards(ProviderSessionGuard)
@Controller({ path: history.controllerPath, version: history.version ?? VERSION_NEUTRAL })
export class OrganizationRoundHistoryController {
  constructor(private readonly listHistory: ListOrganizationRoundHistory, private readonly runner: EffectRunner) {}

  @Get(history.handlerPath)
  @ApiOperation({ operationId: history.operationId, summary: history.summary })
  @ApiResponse({ status: 200, description: history.successResponses[200].description })
  @ApiResponse({ status: 400, description: history.problemResponses[400].description })
  @ApiResponse({ status: 401, description: history.problemResponses[401].description })
  @ApiResponse({ status: 404, description: history.problemResponses[404].description })
  @ApiResponse({ status: 500, description: history.problemResponses[500].description })
  @ApiResponse({ status: 503, description: history.problemResponses[503].description })
  @ResponseSchema(history.successResponses[200].schema)
  async list(
    @Param("organizationId", new StandardSchemaPipe(history.pathSchema.shape.organizationId)) organizationId: string,
    @Query(new StandardSchemaPipe(history.querySchema)) query: OrganizationRoundHistoryQuery,
  ): Promise<OrganizationRoundHistoryV1Response> {
    try {
      return toOrganizationRoundHistoryResponse(await this.runner.run(this.listHistory.execute({
        organizationId: BigInt(organizationId),
        itemFilter: itemFilterOf(query),
      })));
    } catch (error) {
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
