/** @module 책임: 공고 칸 요약 operation(#499)의 세션 인가·입력·응답과 application 실패를 HTTP 상태로 연결한다. */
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
import { auctionV1Operations, type AuctionItemCellsQuery, type AuctionItemCellsV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { AuctionNotFound } from "../../../application/find-auction";
import { FindAuctionItemCells, ItemCellAreaNotOnAuction } from "../../application/find-auction-item-cells";
import { auctionId } from "../../../domain/auction-id";
import { toAuctionItemCellsResponse } from "./auction-item-cells.presenter";

const operation = auctionV1Operations.itemCells;

/**
 * 칸 요약은 시장 조회라 다른 공고 read와 같은 로그인 경계다(ADR 0032 §5). 다른 업체를 싣지 않으므로 워크스페이스 배정을 묻지 않는다.
 * 금액 operation(`bid-position`)과 controller를 나누는 이유는 guard가 달라서다 — 한 class에 두면 handler마다 guard를 바꿔 달아야 한다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class AuctionItemCellsController {
  constructor(private readonly findItemCells: FindAuctionItemCells, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async find(
    @Param("auctionId", new StandardSchemaPipe(operation.pathSchema.shape.auctionId)) rawId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: AuctionItemCellsQuery,
  ): Promise<AuctionItemCellsV1Response> {
    let id: bigint;
    let area: bigint | null;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      id = BigInt(rawId);
      area = query.area === undefined ? null : BigInt(query.area);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toAuctionItemCellsResponse(await this.runner.run(this.findItemCells.execute({ auctionId: auctionId(id), areaCodeValueId: area })));
    } catch (error) {
      if (error instanceof AuctionNotFound) throw new NotFoundException({ code: "AUCTION_NOT_FOUND" });
      if (error instanceof ItemCellAreaNotOnAuction) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
