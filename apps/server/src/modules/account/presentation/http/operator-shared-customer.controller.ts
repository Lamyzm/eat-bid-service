/**
 * @module 책임: 함께 넣은 고객 HTTP 계약(고객 화면 사업장 판·업체 화면 판·함께 넣은 공고 목록)을 운영자 인가·use case·공개 응답으로 잇는다
 * (ADR 0094 결정 5, #707, #712).
 */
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
import {
  maxOperatorSharedAttempts,
  operatorSharedCustomerV1Operations,
  type OperatorCustomerSharedCustomersV1Response,
  type OperatorFirmSharedCustomersV1Response,
  type OperatorSharedAttemptsQuery,
  type OperatorSharedAttemptsV1Response,
} from "@eatbid/contracts";

import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import { OperatorFirmNotCounted, OperatorFirmSharedCustomers } from "../../application/operator-firm-shared-customers";
import {
  OperatorCustomerNotFound,
  OperatorSharedBusinessNotFound,
  OperatorSharedCustomers,
  OperatorSharedSelfCounterpart,
} from "../../application/operator-shared-customers";
import {
  toOperatorCustomerSharedCustomersResponse,
  toOperatorFirmSharedCustomersResponse,
  toOperatorSharedAttemptsResponse,
} from "./operator-shared-customer.presenter";

const board = operatorSharedCustomerV1Operations.listOperatorCustomerSharedCustomers;
const attempts = operatorSharedCustomerV1Operations.listOperatorSharedAttempts;
const firmBoard = operatorSharedCustomerV1Operations.listOperatorFirmSharedCustomers;
const firmAttempts = operatorSharedCustomerV1Operations.listOperatorFirmSharedAttempts;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (
    error instanceof OperatorCustomerNotFound || error instanceof OperatorSharedBusinessNotFound || error instanceof OperatorFirmNotCounted
  ) {
    throw new NotFoundException({ code: "NOT_FOUND" });
  }
  if (error instanceof OperatorSharedSelfCounterpart) throw new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof AccountDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  throw error;
}

/** 운영자 전용이다(ADR 0089 결정 9). 다른 고객의 이름과 투찰 공고가 실리므로 클래스 전체에 guard를 둔다. */
@UseGuards(OperatorGuard)
@Controller({ path: board.controllerPath, version: board.version ?? VERSION_NEUTRAL })
export class OperatorSharedCustomerController {
  constructor(
    private readonly shared: OperatorSharedCustomers,
    private readonly firms: OperatorFirmSharedCustomers,
    private readonly runner: EffectRunner,
  ) {}

  @Get(board.handlerPath)
  @ApiOperation({ operationId: board.operationId, summary: board.summary })
  @ApiResponse({ status: 200, description: board.successResponses[200].description })
  @ApiResponse({ status: 400, description: board.problemResponses[400].description })
  @ApiResponse({ status: 401, description: board.problemResponses[401].description })
  @ApiResponse({ status: 403, description: board.problemResponses[403].description })
  @ApiResponse({ status: 404, description: board.problemResponses[404].description })
  @ApiResponse({ status: 500, description: board.problemResponses[500].description })
  @ApiResponse({ status: 503, description: board.problemResponses[503].description })
  @ResponseSchema(board.successResponses[200].schema)
  async listCustomerSharedCustomers(
    @Param("workspaceId", new StandardSchemaPipe(board.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorCustomerSharedCustomersV1Response> {
    try {
      return toOperatorCustomerSharedCustomersResponse(await this.runner.run(this.shared.forCustomer(identifier(rawId))));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(attempts.handlerPath)
  @ApiOperation({ operationId: attempts.operationId, summary: attempts.summary })
  @ApiResponse({ status: 200, description: attempts.successResponses[200].description })
  @ApiResponse({ status: 400, description: attempts.problemResponses[400].description })
  @ApiResponse({ status: 401, description: attempts.problemResponses[401].description })
  @ApiResponse({ status: 403, description: attempts.problemResponses[403].description })
  @ApiResponse({ status: 404, description: attempts.problemResponses[404].description })
  @ApiResponse({ status: 500, description: attempts.problemResponses[500].description })
  @ApiResponse({ status: 503, description: attempts.problemResponses[503].description })
  @ResponseSchema(attempts.successResponses[200].schema)
  async listSharedAttempts(
    @Param("workspaceId", new StandardSchemaPipe(attempts.pathSchema.shape.workspaceId)) rawWorkspaceId: string,
    @Param("businessId", new StandardSchemaPipe(attempts.pathSchema.shape.businessId)) rawBusinessId: string,
    @Query(new StandardSchemaPipe(attempts.querySchema)) query: OperatorSharedAttemptsQuery,
  ): Promise<OperatorSharedAttemptsV1Response> {
    try {
      return toOperatorSharedAttemptsResponse(await this.runner.run(this.shared.attempts({
        workspaceId: identifier(rawWorkspaceId),
        registeredBusinessId: identifier(rawBusinessId),
        counterpartWorkspaceId: identifier(query.with),
        limit: maxOperatorSharedAttempts,
      })));
    } catch (error) {
      return translate(error);
    }
  }
  @Get(firmBoard.handlerPath)
  @ApiOperation({ operationId: firmBoard.operationId, summary: firmBoard.summary })
  @ApiResponse({ status: 200, description: firmBoard.successResponses[200].description })
  @ApiResponse({ status: 400, description: firmBoard.problemResponses[400].description })
  @ApiResponse({ status: 401, description: firmBoard.problemResponses[401].description })
  @ApiResponse({ status: 403, description: firmBoard.problemResponses[403].description })
  @ApiResponse({ status: 404, description: firmBoard.problemResponses[404].description })
  @ApiResponse({ status: 500, description: firmBoard.problemResponses[500].description })
  @ApiResponse({ status: 503, description: firmBoard.problemResponses[503].description })
  @ResponseSchema(firmBoard.successResponses[200].schema)
  async listFirmSharedCustomers(
    @Param("supplierPartyId", new StandardSchemaPipe(firmBoard.pathSchema.shape.supplierPartyId)) rawId: string,
  ): Promise<OperatorFirmSharedCustomersV1Response> {
    try {
      const supplierPartyId = identifier(rawId);
      const view = await this.runner.run(this.firms.board(supplierPartyId));
      if (view === null) throw new NotFoundException({ code: "NOT_FOUND" });
      return toOperatorFirmSharedCustomersResponse(supplierPartyId, view);
    } catch (error) {
      return translate(error);
    }
  }

  @Get(firmAttempts.handlerPath)
  @ApiOperation({ operationId: firmAttempts.operationId, summary: firmAttempts.summary })
  @ApiResponse({ status: 200, description: firmAttempts.successResponses[200].description })
  @ApiResponse({ status: 400, description: firmAttempts.problemResponses[400].description })
  @ApiResponse({ status: 401, description: firmAttempts.problemResponses[401].description })
  @ApiResponse({ status: 403, description: firmAttempts.problemResponses[403].description })
  @ApiResponse({ status: 404, description: firmAttempts.problemResponses[404].description })
  @ApiResponse({ status: 500, description: firmAttempts.problemResponses[500].description })
  @ApiResponse({ status: 503, description: firmAttempts.problemResponses[503].description })
  @ResponseSchema(firmAttempts.successResponses[200].schema)
  async listFirmSharedAttempts(
    @Param("supplierPartyId", new StandardSchemaPipe(firmAttempts.pathSchema.shape.supplierPartyId)) rawId: string,
    @Query(new StandardSchemaPipe(firmAttempts.querySchema)) query: OperatorSharedAttemptsQuery,
  ): Promise<OperatorSharedAttemptsV1Response> {
    try {
      const found = await this.runner.run(this.firms.attempts({
        supplierPartyId: identifier(rawId),
        counterpartWorkspaceId: identifier(query.with),
        limit: maxOperatorSharedAttempts,
      }));
      if (found === null || found instanceof OperatorFirmNotCounted) throw new NotFoundException({ code: "NOT_FOUND" });
      // 업체 쪽은 늘 투찰로 센다.
      return toOperatorSharedAttemptsResponse({ ...found, basis: "bids" });
    } catch (error) {
      return translate(error);
    }
  }
}
