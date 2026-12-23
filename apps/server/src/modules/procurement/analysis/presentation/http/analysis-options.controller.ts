/**
 * @module 책임: 분석 조건 막대의 판 셋 HTTP 계약(`findAnalysisRegionOptions`·`findAnalysisItemOptions`·
 * `findAnalysisOrganizationOptions`)을 application Effect와 공개 응답·실패 번역으로 연결한다.
 */
import { BadRequestException, Controller, Get, Query, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  analysisV1Operations,
  type AnalysisItemOptionsV1Response,
  type AnalysisOrganizationOptionsV1Response,
  type AnalysisRegionOptionsV1Response,
} from "@eatbid/contracts";
import type { z } from "zod";
import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import {
  FindAnalysisItemOptions,
  FindAnalysisOrganizationOptions,
  FindAnalysisRegionOptions,
  type FindAnalysisOptionsInput,
  type FindAnalysisOrganizationOptionsInput,
  type FindAnalysisRegionOptionsInput,
} from "../../application/find-analysis-options";
import { analysisConditionInputOf } from "./analysis-condition-input";
import { analysisFailureOf } from "./analysis-failure";
import {
  toAnalysisItemOptionsResponse,
  toAnalysisOrganizationOptionsResponse,
  toAnalysisRegionOptionsResponse,
} from "./analysis-options.presenter";

const regionOperation = analysisV1Operations.findRegionOptions;
const itemOperation = analysisV1Operations.findItemOptions;
const organizationOperation = analysisV1Operations.findOrganizationOptions;

type RegionOptionsQuery = z.output<typeof regionOperation.querySchema>;
type ItemOptionsQuery = z.output<typeof itemOperation.querySchema>;
type OrganizationOptionsQuery = z.output<typeof organizationOperation.querySchema>;

/** 세 판의 공통 조건이다. 다른 분석 조회와 같은 변환을 써야 판의 건수와 그림의 표본이 같은 코호트를 말한다. */
function optionsInputOf(query: ItemOptionsQuery): FindAnalysisOptionsInput {
  return { ...analysisConditionInputOf(query), rateBasis: query.rateBasis ?? "assessment" };
}

/**
 * 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 경계 안에서 닫는다. use case의 예상 실패만 공개 taxonomy로
 * 번역하고, 알 수 없는 결함은 전역 필터에 맡긴다(분석 조회 공통 규칙).
 */
async function answer<Input, Response>(
  convert: () => Input,
  run: (input: Input) => Promise<Response>,
): Promise<Response> {
  let input: Input;
  try {
    input = convert();
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
  try {
    return await run(input);
  } catch (error) {
    throw analysisFailureOf(error);
  }
}

/** 분석은 로그인해야 열린다. 다른 분석 조회와 같은 게이트를 class에 붙여, handler를 더할 때 빠뜨려도 공개되지 않게 한다. */
@UseGuards(ProviderSessionGuard)
@Controller({
  path: itemOperation.controllerPath,
  version: itemOperation.version ?? VERSION_NEUTRAL,
})
export class AnalysisOptionsController {
  constructor(
    private readonly findRegionOptions: FindAnalysisRegionOptions,
    private readonly findItemOptions: FindAnalysisItemOptions,
    private readonly findOrganizationOptions: FindAnalysisOrganizationOptions,
    private readonly effectRunner: EffectRunner,
  ) {}

  @Get(regionOperation.handlerPath)
  @ApiOperation({ operationId: regionOperation.operationId, summary: regionOperation.summary })
  @ApiResponse({ status: 200, description: regionOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: regionOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: regionOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: regionOperation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: regionOperation.problemResponses[503].description })
  @ResponseSchema(regionOperation.successResponses[200].schema)
  findRegionOptionsHandler(
    @Query(new StandardSchemaPipe(regionOperation.querySchema)) query: RegionOptionsQuery,
  ): Promise<AnalysisRegionOptionsV1Response> {
    return answer(
      (): FindAnalysisRegionOptionsInput => ({
        ...optionsInputOf(query),
        sido: query.sido === undefined ? null : BigInt(query.sido),
      }),
      async (input) => toAnalysisRegionOptionsResponse(await this.effectRunner.run(this.findRegionOptions.execute(input))),
    );
  }

  @Get(itemOperation.handlerPath)
  @ApiOperation({ operationId: itemOperation.operationId, summary: itemOperation.summary })
  @ApiResponse({ status: 200, description: itemOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: itemOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: itemOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: itemOperation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: itemOperation.problemResponses[503].description })
  @ResponseSchema(itemOperation.successResponses[200].schema)
  findItemOptionsHandler(
    @Query(new StandardSchemaPipe(itemOperation.querySchema)) query: ItemOptionsQuery,
  ): Promise<AnalysisItemOptionsV1Response> {
    return answer(
      () => optionsInputOf(query),
      async (input) => toAnalysisItemOptionsResponse(await this.effectRunner.run(this.findItemOptions.execute(input))),
    );
  }

  @Get(organizationOperation.handlerPath)
  @ApiOperation({ operationId: organizationOperation.operationId, summary: organizationOperation.summary })
  @ApiResponse({ status: 200, description: organizationOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: organizationOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: organizationOperation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: organizationOperation.problemResponses[404].description })
  @ApiResponse({ status: 503, description: organizationOperation.problemResponses[503].description })
  @ResponseSchema(organizationOperation.successResponses[200].schema)
  findOrganizationOptionsHandler(
    @Query(new StandardSchemaPipe(organizationOperation.querySchema)) query: OrganizationOptionsQuery,
  ): Promise<AnalysisOrganizationOptionsV1Response> {
    return answer(
      (): FindAnalysisOrganizationOptionsInput => ({
        ...optionsInputOf(query),
        organizationQuery: query.organizationQuery ?? null,
      }),
      async (input) => toAnalysisOrganizationOptionsResponse(
        await this.effectRunner.run(this.findOrganizationOptions.execute(input)),
      ),
    );
  }
}
