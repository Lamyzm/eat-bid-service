/**
 * @module 책임: 개찰일 목록(`listOpeningDays`)과 개찰 하루(`getOpeningDay`) HTTP 계약을 로그인 인가·입력·use case·재검증 캐시 헤더와 실패(달력에 없거나
 * 목록보다 이른 날 400, 원장 503)로 잇는다.
 */
import { BadRequestException, Controller, Get, Param, Query, Res, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { openingDayV1Operations, type OpeningDaysV1Response, type OpeningDayV1Response } from "@eatbid/contracts";
import type { Response } from "express";
import type { z } from "zod";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { GetOpeningDay } from "../../application/get-opening-day";
import { ListOpeningDays } from "../../application/list-opening-days";
import { OpeningDayBeforeList, OpeningDayNotOnCalendar } from "../../application/opening-day-window";
import { openingDayEntityTag, toOpeningDayResponse, toOpeningDaysResponse } from "./opening-day.presenter";

const list = openingDayV1Operations.listOpeningDays;
const operation = openingDayV1Operations.getOpeningDay;

/**
 * 지난 개찰의 명단은 eaT가 공개한 사실이라 로그인만 묻는다(ADR 0134 결정 6). class에 guard를 붙이는 이유는 새 handler가 decorator를 빠뜨려 혼자 공개되는
 * 일을 막기 위해서다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class OpeningDayController {
  constructor(
    private readonly listOpeningDays: ListOpeningDays,
    private readonly getOpeningDay: GetOpeningDay,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async list(): Promise<OpeningDaysV1Response> {
    try {
      return toOpeningDaysResponse(await this.runner.run(this.listOpeningDays.execute()));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(
    @Param("day", new StandardSchemaPipe(operation.pathSchema.shape.day)) day: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: z.output<typeof operation.querySchema>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OpeningDayV1Response> {
    try {
      const body = toOpeningDayResponse(await this.runner.run(this.getOpeningDay.execute({
        day,
        sidoCodeValueId: query.sido === undefined ? null : BigInt(query.sido),
      })));
      // 전역 middleware가 붙인 `no-store`를 성공 응답에서만 재검증으로 바꾼다. 본문은 계정과 무관하지만 로그인 뒤에만 열리므로 공유 캐시에는 두지
      // 않는다(`private`). ETag를 직접 달면 Express가 `If-None-Match`와 견줘 304를 낸다.
      response.setHeader("Cache-Control", "private, no-cache");
      response.setHeader("ETag", openingDayEntityTag(body));
      return body;
    } catch (error) {
      if (error instanceof OpeningDayNotOnCalendar || error instanceof OpeningDayBeforeList) {
        throw new BadRequestException({ code: "VALIDATION_ERROR" });
      }
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
