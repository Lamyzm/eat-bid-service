/**
 * @module 책임: 학교의 지난 회차(`listOrganizationRounds`)의 로그인 인가·입력 변환·응답과 application 실패(없는 기관 404·의존성 503)를 HTTP로
 * 잇는다(#1245).
 */
import {
  BadRequestException,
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
import { organizationDetailV1Operations, type OrganizationRoundsQuery, type OrganizationRoundsV1Response } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import type { AnalysisItemFilter } from "../../../application/analysis-time-series-reader";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import { DEFAULT_ROUND_POINTS, ListOrganizationRounds } from "../../application/list-organization-rounds";
import { toOrganizationRoundsResponse } from "./organization-rounds.presenter";

const rounds = organizationDetailV1Operations.listOrganizationRounds;

/** 분석 조건과 같은 품목 뜻이다 — `only`는 품목 모름만, 원자는 OR, `include`는 원자와 품목 모름을 함께. */
export function itemFilterOf(query: { readonly items?: readonly AnalysisItemFilterAtom[]; readonly itemUnknown?: "include" | "only" }): AnalysisItemFilter {
  if (query.itemUnknown === "only") return { kind: "unknown" };
  if (query.items === undefined) return { kind: "all" };
  return { kind: "atoms", atoms: query.items, unknown: query.itemUnknown === "include" };
}

type AnalysisItemFilterAtom = Extract<AnalysisItemFilter, { kind: "atoms" }>["atoms"][number];

/**
 * eaT가 공개한 명단에서 센 학교의 사실이라 로그인만 묻는다(학교 상세 다른 공개 operation과 같은 경계). 이용권과 상관없다(#1245 결정).
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: rounds.controllerPath, version: rounds.version ?? VERSION_NEUTRAL })
export class OrganizationRoundsController {
  constructor(private readonly listRounds: ListOrganizationRounds, private readonly runner: EffectRunner) {}

  @Get(rounds.handlerPath)
  @ApiOperation({ operationId: rounds.operationId, summary: rounds.summary })
  @ApiResponse({ status: 200, description: rounds.successResponses[200].description })
  @ApiResponse({ status: 400, description: rounds.problemResponses[400].description })
  @ApiResponse({ status: 401, description: rounds.problemResponses[401].description })
  @ApiResponse({ status: 404, description: rounds.problemResponses[404].description })
  @ApiResponse({ status: 500, description: rounds.problemResponses[500].description })
  @ApiResponse({ status: 503, description: rounds.problemResponses[503].description })
  @ResponseSchema(rounds.successResponses[200].schema)
  async list(
    @Param("organizationId", new StandardSchemaPipe(rounds.pathSchema.shape.organizationId)) organizationId: string,
    @Query(new StandardSchemaPipe(rounds.querySchema)) query: OrganizationRoundsQuery,
  ): Promise<OrganizationRoundsV1Response> {
    let before: Temporal.Instant | null;
    try {
      // 계약이 순간 글 꼴을 이미 검증했다. 변환이 던지면 transport 400 경계 안에서 닫는다.
      before = query.before === undefined ? null : Temporal.Instant.from(query.before);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toOrganizationRoundsResponse(await this.runner.run(this.listRounds.execute({
        organizationId: BigInt(organizationId),
        months: query.period === "12m" ? 12 : 24,
        itemFilter: itemFilterOf(query),
        floorRate: query.floorRate ?? null,
        before,
        pointsLimit: query.include?.includes("points") === true ? query.pointsLimit ?? DEFAULT_ROUND_POINTS : 0,
      })));
    } catch (error) {
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
