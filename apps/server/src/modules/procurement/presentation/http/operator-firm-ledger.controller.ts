/** @module 책임: 운영자 업체 장부 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇고 application 실패를 HTTP 상태로 옮긴다(#403). */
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
import { operatorFirmLedgerV1Operations, type OperatorFirmLedgerQuery, type OperatorFirmLedgerV1Response } from "@eatbid/contracts";

import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { AuctionLedgerWindowInvalid } from "../../application/get-auction-ledger";
import { GetOperatorFirmLedger } from "../../application/get-operator-firm-ledger";
import { OperatorFirmNotFound } from "../../application/operator-firms";
import { kstMonth } from "../../domain/kst-month";
import { toOperatorFirmLedgerResponse } from "./operator-firm-ledger.presenter";

const operation = operatorFirmLedgerV1Operations.getOperatorFirmLedger;

/**
 * 운영자 전용이다. 이용권·학습 지정·연결 계정과 상관없이 어느 업체의 투찰과 그때의 eatbid 값이든 펼치므로(ADR 0089 결정 7) 손님에게
 * 열리면 남의 업체 성적이 보인다. guard가 업체 조회보다 먼저 막아 권한 없는 요청이 업체 유무를 404로 알아내지 못한다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class OperatorFirmLedgerController {
  constructor(private readonly getLedger: GetOperatorFirmLedger, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async find(
    @Param("supplierPartyId", new StandardSchemaPipe(operation.pathSchema.shape.supplierPartyId)) supplierPartyId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: OperatorFirmLedgerQuery,
  ): Promise<OperatorFirmLedgerV1Response> {
    try {
      return toOperatorFirmLedgerResponse(await this.runner.run(this.getLedger.execute({
        supplierPartyId: BigInt(supplierPartyId),
        fromMonth: kstMonth(query.fromMonth),
        throughMonth: kstMonth(query.throughMonth),
        skipFormula: query.formula === "skip",
      })));
    } catch (error) {
      if (error instanceof AuctionLedgerWindowInvalid) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof OperatorFirmNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
