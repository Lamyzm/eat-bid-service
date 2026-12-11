/** @module 책임: 운영자가 업체 이름을 닫고 되돌리는 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(#681). */
import {
  BadRequestException,
  Body,
  Controller,
  NotFoundException,
  Param,
  Put,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmNameClosureV1Operations,
  type OperatorFirmNameClosureBody,
  type OperatorFirmNameClosureV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AdministerFirmNameClosures } from "../../application/administer-firm-name-closures";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { OperatorFirmNotFound } from "../../application/operator-firms";

const operation = operatorFirmNameClosureV1Operations.setOperatorFirmNameClosure;

/**
 * 운영자 전용이다. 닫기는 고객 응답 다섯에서 그 업체 이름과 ID를 내리므로, 손님이 남의 업체를 닫거나 자기 경쟁사를 감추는 길이 되면
 * 안 된다. 처리한 사람은 guard가 해소한 principal로 기록에 남는다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class OperatorFirmNameClosureController {
  constructor(private readonly administer: AdministerFirmNameClosures) {}

  @Put(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async setClosure(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("supplierPartyId", new StandardSchemaPipe(operation.pathSchema.shape.supplierPartyId)) rawId: string,
    @Body(new StandardSchemaPipe(operation.bodySchema)) body: OperatorFirmNameClosureBody,
  ): Promise<OperatorFirmNameClosureV1Response> {
    let supplierPartyId: bigint;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      supplierPartyId = BigInt(rawId);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      const outcome = await this.administer.set(principal.principalId, supplierPartyId, body);
      return { supplierPartyId: outcome.supplierPartyId.toString(), closed: outcome.closed, changed: outcome.changed };
    } catch (error) {
      if (error instanceof OperatorFirmNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
