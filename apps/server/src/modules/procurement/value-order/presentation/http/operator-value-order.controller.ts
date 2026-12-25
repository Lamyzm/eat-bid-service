/** @module 책임: 운영자 값 배정 순서 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇고 application 실패를 HTTP 상태로 옮긴다(#1395). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorValueOrderV1Operations,
  type OperatorValueOrderBoardQuery,
  type OperatorValueOrderBoardV1Response,
  type OperatorValueOrderNoticesQuery,
  type OperatorValueOrderNoticesV1Response,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { kstMonth } from "../../../domain/kst-month";
import { GetValueOrderBoard } from "../../application/get-value-order-board";
import { ListValueOrderNotices } from "../../application/list-value-order-notices";
import { toOperatorValueOrderBoardResponse, toOperatorValueOrderNoticesResponse } from "./operator-value-order.presenter";

const board = operatorValueOrderV1Operations.getOperatorValueOrderBoard;
const notices = operatorValueOrderV1Operations.listOperatorValueOrderNotices;

const idOf = (text: string | undefined) => text === undefined ? null : BigInt(text);

/**
 * 운영자 전용이다. 한 고객의 사업장끼리 누가 늦게 받아 기대가 얼마나 줄었는지를 고객 이름과 함께 싣는다. 고객에게는 보이지 않기로 한 사실이라
 * guard 없이 열리면 안 된다(ADR 0142). 읽기만 있고 배정을 바꾸는 operation은 두지 않는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: board.controllerPath, version: board.version ?? VERSION_NEUTRAL })
export class OperatorValueOrderController {
  constructor(
    private readonly getBoard: GetValueOrderBoard,
    private readonly listNotices: ListValueOrderNotices,
    private readonly runner: EffectRunner,
  ) {}

  @Get(board.handlerPath)
  @ApiOperation({ operationId: board.operationId, summary: board.summary })
  @ApiResponse({ status: 200, description: board.successResponses[200].description })
  @ApiResponse({ status: 400, description: board.problemResponses[400].description })
  @ApiResponse({ status: 401, description: board.problemResponses[401].description })
  @ApiResponse({ status: 403, description: board.problemResponses[403].description })
  @ApiResponse({ status: 500, description: board.problemResponses[500].description })
  @ApiResponse({ status: 503, description: board.problemResponses[503].description })
  @ResponseSchema(board.successResponses[200].schema)
  async findBoard(@Query(new StandardSchemaPipe(board.querySchema)) query: OperatorValueOrderBoardQuery): Promise<OperatorValueOrderBoardV1Response> {
    return toOperatorValueOrderBoardResponse(await this.run(this.getBoard.execute({
      month: query.month === undefined ? null : kstMonth(query.month),
      areaId: idOf(query.areaId),
    })));
  }

  @Get(notices.handlerPath)
  @ApiOperation({ operationId: notices.operationId, summary: notices.summary })
  @ApiResponse({ status: 200, description: notices.successResponses[200].description })
  @ApiResponse({ status: 400, description: notices.problemResponses[400].description })
  @ApiResponse({ status: 401, description: notices.problemResponses[401].description })
  @ApiResponse({ status: 403, description: notices.problemResponses[403].description })
  @ApiResponse({ status: 500, description: notices.problemResponses[500].description })
  @ApiResponse({ status: 503, description: notices.problemResponses[503].description })
  @ResponseSchema(notices.successResponses[200].schema)
  async findNotices(@Query(new StandardSchemaPipe(notices.querySchema)) query: OperatorValueOrderNoticesQuery): Promise<OperatorValueOrderNoticesV1Response> {
    return toOperatorValueOrderNoticesResponse(await this.run(this.listNotices.execute({
      month: query.month === undefined ? null : kstMonth(query.month),
      areaId: idOf(query.areaId),
      registeredBusinessId: idOf(query.businessId),
      multipleOnly: query.opened === "multiple",
      offset: query.offset,
      limit: query.limit,
    })));
  }

  private async run<A>(effect: Effect.Effect<A, ProcurementDependencyUnavailable>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
