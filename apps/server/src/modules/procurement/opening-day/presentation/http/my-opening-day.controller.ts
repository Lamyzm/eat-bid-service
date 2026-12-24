/**
 * @module 책임: 내 개찰일 목록(`listMyOpeningDays`)과 내 개찰 하루(`getMyOpeningDay`) HTTP 계약을 app 계정 인가·입력·use case와 실패(달력에 없는 날 400,
 * 남의 사업장 403, 원장 503)로 잇는다.
 */
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myOpeningDayV1Operations, type MyOpeningDaysV1Response, type MyOpeningDayV1Response } from "@eatbid/contracts";
import type { z } from "zod";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { GetMyOpeningDay } from "../../application/get-my-opening-day";
import { ListMyOpeningDays } from "../../application/list-my-opening-days";
import { OpeningDayNotOnCalendar } from "../../application/opening-day-window";
import { toMyOpeningDayResponse, toMyOpeningDaysResponse } from "./my-opening-day.presenter";

const list = myOpeningDayV1Operations.listMyOpeningDays;
const operation = myOpeningDayV1Operations.getMyOpeningDay;

/** 남의 사업장은 403이다. 있는지 없는지를 404로 나누면 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof OpeningDayNotOnCalendar) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/** 다시 계산한 값은 지난 공고의 값이라 이용권을 묻지 않는다(ADR 0128 결정 6). 읽는 업체는 요청 계정의 활성 등록 사업장뿐이다. */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyOpeningDayController {
  constructor(
    private readonly listMyOpeningDays: ListMyOpeningDays,
    private readonly getMyOpeningDay: GetMyOpeningDay,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 400, description: list.problemResponses[400].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async list(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(list.querySchema)) query: z.output<typeof list.querySchema>,
  ): Promise<MyOpeningDaysV1Response> {
    try {
      return toMyOpeningDaysResponse(await this.runner.run(this.listMyOpeningDays.execute({
        workspaceId: principal.workspace.workspaceId,
        // id는 계약이 양의 10진 문자열로 이미 검증했다. 같은 사업장을 두 번 고르면 한 번으로 접는다.
        businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((id) => BigInt(id)))],
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async read(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("day", new StandardSchemaPipe(operation.pathSchema.shape.day)) day: string,
  ): Promise<MyOpeningDayV1Response> {
    try {
      return toMyOpeningDayResponse(await this.runner.run(this.getMyOpeningDay.execute({ workspaceId: principal.workspace.workspaceId, day })));
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
