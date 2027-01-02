/** @module 책임: 업체 값 비교 읽기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0162). */
import { Controller, Get, Param, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmValueComparisonV1Operations,
  type OperatorFirmValueComparisonListV1Response,
  type OperatorFirmValueComparisonV1Response,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { FirmValueComparisonUnavailable, ReadFirmValueComparison } from "../../application/read-firm-value-comparison";
import { toFirmValueComparisonListResponse, toFirmValueComparisonResponse } from "./operator-firm-value-comparison.presenter";

const list = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparisons;
const one = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparison;

/** 운영자 전용이다. 업체마다의 성적이 실리므로 클래스 전체에 guard를 둔다. */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorFirmValueComparisonController {
  constructor(
    private readonly comparison: ReadFirmValueComparison,
    private readonly runner: EffectRunner,
  ) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async readList(): Promise<OperatorFirmValueComparisonListV1Response> {
    return toFirmValueComparisonListResponse(await this.run(this.comparison.list()));
  }

  @Get(one.handlerPath)
  @ApiOperation({ operationId: one.operationId, summary: one.summary })
  @ApiResponse({ status: 200, description: one.successResponses[200].description })
  @ApiResponse({ status: 400, description: one.problemResponses[400].description })
  @ApiResponse({ status: 401, description: one.problemResponses[401].description })
  @ApiResponse({ status: 403, description: one.problemResponses[403].description })
  @ApiResponse({ status: 500, description: one.problemResponses[500].description })
  @ApiResponse({ status: 503, description: one.problemResponses[503].description })
  @ResponseSchema(one.successResponses[200].schema)
  async readFirm(@Param("supplierPartyId", new StandardSchemaPipe(one.pathSchema.shape.supplierPartyId)) rawId: string): Promise<OperatorFirmValueComparisonV1Response> {
    return toFirmValueComparisonResponse(await this.run(this.comparison.firm(BigInt(rawId))));
  }

  private async run<A>(effect: Effect.Effect<A, FirmValueComparisonUnavailable>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다.
      if (error instanceof FirmValueComparisonUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      }
      throw error;
    }
  }
}
