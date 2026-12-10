/** @module 책임: 운영자 수집 관제 보드·모드 상세 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(ADR 0092, #574). */
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorCollectionMonitorV1Operations,
  type CollectionBoardV1Response,
  type CollectionSourceDetailV1Response,
} from "@eatbid/contracts";

import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import {
  CollectionMonitorUnavailable,
  CollectionSourceNotFound,
  ReadCollectionMonitor,
} from "../../application/read-collection-monitor";
import { toCollectionBoardResponse, toCollectionSourceDetailResponse } from "./collection-monitor.presenter";

const board = operatorCollectionMonitorV1Operations.getCollectionBoard;
const detail = operatorCollectionMonitorV1Operations.getCollectionSourceDetail;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof CollectionSourceNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof CollectionMonitorUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/**
 * 운영자 전용이다. 수집 원장과 감시 원장은 고객 화면에 열지 않는다. 읽기만 한다 — 일시정지·재실행 같은 조작은 첫 판에서 뺐고(#536),
 * 생기면 명령 operation과 감사 기록을 따로 둔다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: board.controllerPath, version: board.version ?? VERSION_NEUTRAL })
export class OperatorCollectionMonitorController {
  constructor(private readonly monitor: ReadCollectionMonitor, private readonly runner: EffectRunner) {}

  @Get(board.handlerPath)
  @ApiOperation({ operationId: board.operationId, summary: board.summary })
  @ApiResponse({ status: 200, description: board.successResponses[200].description })
  @ApiResponse({ status: 401, description: board.problemResponses[401].description })
  @ApiResponse({ status: 403, description: board.problemResponses[403].description })
  @ApiResponse({ status: 500, description: board.problemResponses[500].description })
  @ApiResponse({ status: 503, description: board.problemResponses[503].description })
  @ResponseSchema(board.successResponses[200].schema)
  async readBoard(): Promise<CollectionBoardV1Response> {
    try {
      return toCollectionBoardResponse(await this.runner.run(this.monitor.board()));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(detail.handlerPath)
  @ApiOperation({ operationId: detail.operationId, summary: detail.summary })
  @ApiResponse({ status: 200, description: detail.successResponses[200].description })
  @ApiResponse({ status: 400, description: detail.problemResponses[400].description })
  @ApiResponse({ status: 401, description: detail.problemResponses[401].description })
  @ApiResponse({ status: 403, description: detail.problemResponses[403].description })
  @ApiResponse({ status: 404, description: detail.problemResponses[404].description })
  @ApiResponse({ status: 500, description: detail.problemResponses[500].description })
  @ApiResponse({ status: 503, description: detail.problemResponses[503].description })
  @ResponseSchema(detail.successResponses[200].schema)
  async readSource(
    @Param("collectionSourceId", new StandardSchemaPipe(detail.pathSchema.shape.collectionSourceId)) rawId: string,
  ): Promise<CollectionSourceDetailV1Response> {
    const collectionSourceId = identifier(rawId);
    try {
      return toCollectionSourceDetailResponse(await this.runner.run(this.monitor.source(collectionSourceId)));
    } catch (error) {
      return translate(error);
    }
  }
}
