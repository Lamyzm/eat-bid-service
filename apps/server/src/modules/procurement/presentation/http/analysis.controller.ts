/** @module 책임: 분석 시간축 HTTP 계약을 application Effect와 상태별 공개 응답으로 연결한다. */
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  analysisV1Operations,
  type AnalysisConditionOptionsV1Response,
  type AnalysisHistoryV1Response,
  type AnalysisDistributionV1Response,
  type AnalysisTimeSeriesV1Response,
} from "@eatbid/contracts";
import { baseRelativeBidRate, canonicalDecimal, observedBidRate } from "@eatbid/domain";
import type { z } from "zod";
import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import {
  AnalysisRegionNotFound,
  FindAnalysisTimeSeries,
  type FindAnalysisTimeSeriesInput,
} from "../../application/find-analysis-time-series";
import {
  FindAnalysisConditionOptions,
  type FindAnalysisConditionOptionsInput,
} from "../../application/find-analysis-condition-options";
import {
  AnalysisHistoryBuildChanged,
  AnalysisHistoryCursorInvalid,
  FindAnalysisHistory,
  type FindAnalysisHistoryInput,
} from "../../application/find-analysis-history";
import {
  FindAnalysisDistribution,
  type FindAnalysisDistributionInput,
} from "../../application/find-analysis-distribution";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { analysisConditionInputOf } from "../../analysis/presentation/http/analysis-condition-input";
import { toAnalysisConditionOptionsResponse } from "./analysis-condition-options.presenter";
import { toAnalysisTimeSeriesResponse } from "./analysis.presenter";
import { toAnalysisHistoryResponse } from "./analysis-history.presenter";
import { toAnalysisDistributionResponse } from "./analysis-distribution.presenter";

const operation = analysisV1Operations.findTimeSeries;
const optionsOperation = analysisV1Operations.findConditionOptions;
const historyOperation = analysisV1Operations.findHistory;
const distributionOperation = analysisV1Operations.findDistribution;

type TimeSeriesQuery = z.output<typeof operation.querySchema>;
type ConditionOptionsQuery = z.output<typeof optionsOperation.querySchema>;
type HistoryQuery = z.output<typeof historyOperation.querySchema>;
type DistributionQuery = z.output<typeof distributionOperation.querySchema>;

/** 시간축은 공통 조건에 겹쳐 찍을 기관만 더한다. 조건 변환은 다른 분석 조회와 같은 함수다. */
function inputOf(query: TimeSeriesQuery): FindAnalysisTimeSeriesInput {
  return {
    ...analysisConditionInputOf(query),
    overlayOrganizationIds: (query.overlayOrganizationIds ?? []).map((value) => BigInt(value)),
  };
}

/**
 * 분포는 공통 조건에 값 축과 요약 요청을 더한다. `below`는 계약이 축과 자릿수를 맞췄으므로 그 축의 값으로 옮긴다 — 다른 축의 값으로
 * 기준을 세우면 분모가 다른 두 수를 비교하게 된다.
 */
function distributionInputOf(query: DistributionQuery): FindAnalysisDistributionInput {
  const rateBasis = query.rateBasis ?? "assessment";
  const below = query.below === undefined
    ? null
    : rateBasis === "base"
      ? { basis: "base" as const, rate: baseRelativeBidRate(canonicalDecimal(query.below, 4)) }
      : { basis: "assessment" as const, rate: observedBidRate(query.below) };
  return {
    ...analysisConditionInputOf(query),
    rateBasis,
    summary: query.include === "summary" ? { below } : null,
  };
}

/**
 * 분석은 로그인해야 열린다. class에 붙이는 이유는 이 controller에 새 handler가 붙을 때 decorator를
 * 빠뜨리면 그 하나만 조용히 공개되기 때문이다. 유료 인가 경계는 EAT-221이 이 자리에 더한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({
  path: operation.controllerPath,
  version: operation.version ?? VERSION_NEUTRAL,
})
export class AnalysisController {
  constructor(
    private readonly findTimeSeries: FindAnalysisTimeSeries,
    private readonly findConditionOptions: FindAnalysisConditionOptions,
    private readonly findHistory: FindAnalysisHistory,
    private readonly findDistribution: FindAnalysisDistribution,
    private readonly effectRunner: EffectRunner,
  ) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async findTimeSeriesHandler(
    @Query(new StandardSchemaPipe(operation.querySchema)) query: TimeSeriesQuery,
  ): Promise<AnalysisTimeSeriesV1Response> {
    let input: FindAnalysisTimeSeriesInput;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 경계 안에서 닫는다.
      input = inputOf(query);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      // use case는 내부 record를 돌려주고 wire 직렬화는 presenter가 한다(ADR 0045 결정 1).
      return toAnalysisTimeSeriesResponse(await this.effectRunner.run(this.findTimeSeries.execute(input)));
    } catch (error) {
      // use case의 예상 실패만 공개 taxonomy로 번역하고, 알 수 없는 결함은 전역 필터에 맡긴다.
      if (error instanceof OrganizationNotFound) {
        throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      }
      // 지역 코드값은 자원별 404 allowlist에 없다. 없는 지역은 일반 NOT_FOUND로 닫는다.
      if (error instanceof AnalysisRegionNotFound) {
        throw new NotFoundException({ code: "NOT_FOUND" });
      }
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }

  @Get(optionsOperation.handlerPath)
  @ApiOperation({ operationId: optionsOperation.operationId, summary: optionsOperation.summary })
  @ApiResponse({ status: 200, description: optionsOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: optionsOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: optionsOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: optionsOperation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: optionsOperation.problemResponses[503].description })
  @ResponseSchema(optionsOperation.successResponses[200].schema)
  async findConditionOptionsHandler(
    @Query(new StandardSchemaPipe(optionsOperation.querySchema)) query: ConditionOptionsQuery,
  ): Promise<AnalysisConditionOptionsV1Response> {
    let input: FindAnalysisConditionOptionsInput;
    try {
      input = optionsInputOf(query);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toAnalysisConditionOptionsResponse(
        await this.effectRunner.run(this.findConditionOptions.execute(input)),
      );
    } catch (error) {
      throw translate(error);
    }
  }

  @Get(historyOperation.handlerPath)
  @ApiOperation({ operationId: historyOperation.operationId, summary: historyOperation.summary })
  @ApiResponse({ status: 200, description: historyOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: historyOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: historyOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: historyOperation.problemResponses[404].description })
  @ApiResponse({ status: 409, description: historyOperation.problemResponses[409].description })
  @ApiResponse({ status: 503, description: historyOperation.problemResponses[503].description })
  @ResponseSchema(historyOperation.successResponses[200].schema)
  async findHistoryHandler(
    @Query(new StandardSchemaPipe(historyOperation.querySchema)) query: HistoryQuery,
  ): Promise<AnalysisHistoryV1Response> {
    let input: FindAnalysisHistoryInput;
    try {
      input = historyInputOf(query);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toAnalysisHistoryResponse(await this.effectRunner.run(this.findHistory.execute(input)));
    } catch (error) {
      throw translate(error);
    }
  }

  @Get(distributionOperation.handlerPath)
  @ApiOperation({ operationId: distributionOperation.operationId, summary: distributionOperation.summary })
  @ApiResponse({ status: 200, description: distributionOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: distributionOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: distributionOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: distributionOperation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: distributionOperation.problemResponses[503].description })
  @ResponseSchema(distributionOperation.successResponses[200].schema)
  async findDistributionHandler(
    @Query(new StandardSchemaPipe(distributionOperation.querySchema)) query: DistributionQuery,
  ): Promise<AnalysisDistributionV1Response> {
    let input: FindAnalysisDistributionInput;
    try {
      // 조건은 시간축과 같은 변환을 쓴다. 같은 변환이어야 두 그림이 같은 코호트를 말한다.
      input = distributionInputOf(query);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      // 값 축은 요청이 보냈을 때만 되돌린다. 보내지 않은 요청의 응답은 옛 모양 그대로다(응답 key 호환).
      return toAnalysisDistributionResponse(
        await this.effectRunner.run(this.findDistribution.execute(input)),
        { echoRateBasis: query.rateBasis !== undefined },
      );
    } catch (error) {
      throw translate(error);
    }
  }
}

/** 이력 요청을 application 입력으로 옮긴다. 조건은 다른 조회와 같은 변환을 쓴다. */
function historyInputOf(query: HistoryQuery): FindAnalysisHistoryInput {
  return {
    ...analysisConditionInputOf(query),
    population: query.population,
    cursorAttemptId: query.cursor === undefined ? null : BigInt(query.cursor),
    limit: query.limit,
    expectedBuildId: query.expectedBuildId === undefined ? null : BigInt(query.expectedBuildId),
  };
}

/**
 * use case의 예상 실패만 공개 taxonomy로 번역하고 알 수 없는 결함은 전역 필터에 맡긴다. 두 handler가
 * 같은 실패를 내므로 번역도 한 곳에서 한다 — 두 벌이면 한쪽만 고쳐져 같은 실패가 다른 상태로 나간다.
 */
function translate(error: unknown): unknown {
  if (error instanceof OrganizationNotFound) return new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
  // 지역 코드값은 자원별 404 allowlist에 없다. 없는 지역은 일반 NOT_FOUND로 닫는다.
  if (error instanceof AnalysisRegionNotFound) return new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) {
    return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  }
  // 요청 오류(다른 목록의 커서)와 기준이 사라진 것(build 교체)을 나눠야 화면이 고칠지 처음부터 다시 읽을지 안다.
  if (error instanceof AnalysisHistoryCursorInvalid) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof AnalysisHistoryBuildChanged) return new ConflictException({ code: "CONFLICT" });
  return error;
}

function optionsInputOf(query: ConditionOptionsQuery): FindAnalysisConditionOptionsInput {
  return {
    ...analysisConditionInputOf(query),
    rateBasis: query.rateBasis ?? "assessment",
    sido: query.sido === undefined ? null : BigInt(query.sido),
    organizationQuery: query.organizationQuery ?? null,
  };
}
