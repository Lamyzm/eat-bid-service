/** @module 책임: 운영자 지역별 고객 사업장 보기와 고객 한 명의 지역별 수 보기 HTTP 계약을 운영자 인가·use case·공개 응답으로 잇는다(#1435). */
import { BadRequestException, Controller, Get, NotFoundException, Param, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorAreaCustomerV1Operations,
  type OperatorAreaCustomersV1Response,
  type OperatorCustomerAreaCountsV1Response,
} from "@eatbid/contracts";

import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { AreaCustomerNotFound, CountAreaCustomers } from "../../application/count-area-customers";
import { toOperatorAreaCustomersResponse, toOperatorCustomerAreaCountsResponse } from "./operator-area-customer.presenter";

const list = operatorAreaCustomerV1Operations.listOperatorAreaCustomers;
const counts = operatorAreaCustomerV1Operations.getOperatorCustomerAreaCounts;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof AreaCustomerNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다. 다른 고객의 수와 이름이 들어 있으므로 고객용 경로에 같은 응답을 두지 않는다(PDR-0044 결정 5). */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorAreaCustomerController {
  constructor(private readonly customers: CountAreaCustomers, private readonly runner: EffectRunner) {}

  @Get(list.handlerPath)
  @ApiOperation({ operationId: list.operationId, summary: list.summary })
  @ApiResponse({ status: 200, description: list.successResponses[200].description })
  @ApiResponse({ status: 401, description: list.problemResponses[401].description })
  @ApiResponse({ status: 403, description: list.problemResponses[403].description })
  @ApiResponse({ status: 500, description: list.problemResponses[500].description })
  @ApiResponse({ status: 503, description: list.problemResponses[503].description })
  @ResponseSchema(list.successResponses[200].schema)
  async listAreaCustomers(): Promise<OperatorAreaCustomersV1Response> {
    try {
      return toOperatorAreaCustomersResponse(await this.runner.run(this.customers.list()));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(counts.handlerPath)
  @ApiOperation({ operationId: counts.operationId, summary: counts.summary })
  @ApiResponse({ status: 200, description: counts.successResponses[200].description })
  @ApiResponse({ status: 401, description: counts.problemResponses[401].description })
  @ApiResponse({ status: 403, description: counts.problemResponses[403].description })
  @ApiResponse({ status: 404, description: counts.problemResponses[404].description })
  @ApiResponse({ status: 500, description: counts.problemResponses[500].description })
  @ApiResponse({ status: 503, description: counts.problemResponses[503].description })
  @ResponseSchema(counts.successResponses[200].schema)
  async readCustomerAreaCounts(
    @Param("workspaceId", new StandardSchemaPipe(counts.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorCustomerAreaCountsV1Response> {
    const workspaceId = identifier(rawId);
    try {
      return toOperatorCustomerAreaCountsResponse(await this.runner.run(this.customers.forCustomer(workspaceId)));
    } catch (error) {
      return translate(error);
    }
  }
}
