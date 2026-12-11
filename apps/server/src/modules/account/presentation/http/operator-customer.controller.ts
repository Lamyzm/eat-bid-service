/**
 * @module 책임: 운영자 고객 목록·고객 한 명·고객 이름 바꾸기·사업장 빼기·고객 연락받을 번호 HTTP 계약을 운영자 인가·use case·공개 응답으로
 * 잇는다(#384·#473·#682).
 */
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorCustomerV1Operations,
  type OperatorCustomerContactPhoneV1Response,
  type OperatorCustomerListQuery,
  type OperatorCustomerListV1Response,
  type OperatorCustomerV1Response,
  type RenameOperatorCustomerCommand,
} from "@eatbid/contracts";

import { OperatorGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import { BrowseOperatorCustomers, OperatorCustomerNotFound } from "../../application/browse-operator-customers";
import { ContactDependencyUnavailable } from "../../application/contact-repository";
import { GetOperatorCustomerContactPhone } from "../../application/manage-contacts";
import { RevokeOperatorCustomerBusiness } from "../../application/revoke-operator-customer-business";
import { toOperatorCustomerListResponse, toOperatorCustomerResponse } from "./operator-customer.presenter";

const list = operatorCustomerV1Operations.listOperatorCustomers;
const read = operatorCustomerV1Operations.getOperatorCustomer;
const contactPhone = operatorCustomerV1Operations.getOperatorCustomerContactPhone;
const rename = operatorCustomerV1Operations.renameOperatorCustomer;
const revoke = operatorCustomerV1Operations.revokeOperatorCustomerBusiness;

function identifier(raw: string): bigint {
  try {
    // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
    return BigInt(raw);
  } catch {
    throw new BadRequestException({ code: "VALIDATION_ERROR" });
  }
}

function translate(error: unknown): never {
  if (error instanceof OperatorCustomerNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
  if (error instanceof AccountDependencyUnavailable || error instanceof ContactDependencyUnavailable) {
    throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  }
  throw error;
}

/**
 * 운영자 전용이다(ADR 0089 결정 9). 로그인 메일을 가리지 않고 싣는다 — 남의 번호로 가입한 것을 가리는 데 쓰므로 운영 화면 안에서는 보인다
 * (admin-area §6.1). 그래서 guard 없이 열리면 고객 전원의 메일이 새므로 클래스 전체에 guard를 둔다.
 */
@UseGuards(OperatorGuard)
@Controller({ path: list.controllerPath, version: list.version ?? VERSION_NEUTRAL })
export class OperatorCustomerController {
  constructor(
    private readonly browse: BrowseOperatorCustomers,
    private readonly revokeBusiness: RevokeOperatorCustomerBusiness,
    private readonly readContactPhone: GetOperatorCustomerContactPhone,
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
  async listCustomers(
    @Query(new StandardSchemaPipe(list.querySchema)) query: OperatorCustomerListQuery,
  ): Promise<OperatorCustomerListV1Response> {
    try {
      return toOperatorCustomerListResponse(await this.runner.run(this.browse.list(query)));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 404, description: read.problemResponses[404].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readCustomer(
    @Param("workspaceId", new StandardSchemaPipe(read.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorCustomerV1Response> {
    try {
      return toOperatorCustomerResponse(await this.runner.run(this.browse.get(identifier(rawId))));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(contactPhone.handlerPath)
  @ApiOperation({ operationId: contactPhone.operationId, summary: contactPhone.summary })
  @ApiResponse({ status: 200, description: contactPhone.successResponses[200].description })
  @ApiResponse({ status: 401, description: contactPhone.problemResponses[401].description })
  @ApiResponse({ status: 403, description: contactPhone.problemResponses[403].description })
  @ApiResponse({ status: 404, description: contactPhone.problemResponses[404].description })
  @ApiResponse({ status: 500, description: contactPhone.problemResponses[500].description })
  @ApiResponse({ status: 503, description: contactPhone.problemResponses[503].description })
  @ResponseSchema(contactPhone.successResponses[200].schema)
  async readCustomerContactPhone(
    @Param("workspaceId", new StandardSchemaPipe(contactPhone.pathSchema.shape.workspaceId)) rawId: string,
  ): Promise<OperatorCustomerContactPhoneV1Response> {
    try {
      return { phoneNumber: await this.runner.run(this.readContactPhone.execute(identifier(rawId))) };
    } catch (error) {
      return translate(error);
    }
  }

  @Put(rename.handlerPath)
  @ApiOperation({ operationId: rename.operationId, summary: rename.summary })
  @ApiResponse({ status: 200, description: rename.successResponses[200].description })
  @ApiResponse({ status: 400, description: rename.problemResponses[400].description })
  @ApiResponse({ status: 401, description: rename.problemResponses[401].description })
  @ApiResponse({ status: 403, description: rename.problemResponses[403].description })
  @ApiResponse({ status: 404, description: rename.problemResponses[404].description })
  @ApiResponse({ status: 500, description: rename.problemResponses[500].description })
  @ApiResponse({ status: 503, description: rename.problemResponses[503].description })
  @ResponseSchema(rename.successResponses[200].schema)
  async renameCustomer(
    @Param("workspaceId", new StandardSchemaPipe(rename.pathSchema.shape.workspaceId)) rawId: string,
    @Body(new StandardSchemaPipe(rename.bodySchema)) body: RenameOperatorCustomerCommand,
  ): Promise<OperatorCustomerV1Response> {
    try {
      return toOperatorCustomerResponse(await this.runner.run(this.browse.rename(identifier(rawId), body.name)));
    } catch (error) {
      return translate(error);
    }
  }

  @Delete(revoke.handlerPath)
  @ApiOperation({ operationId: revoke.operationId, summary: revoke.summary })
  @ApiResponse({ status: 200, description: revoke.successResponses[200].description })
  @ApiResponse({ status: 400, description: revoke.problemResponses[400].description })
  @ApiResponse({ status: 401, description: revoke.problemResponses[401].description })
  @ApiResponse({ status: 403, description: revoke.problemResponses[403].description })
  @ApiResponse({ status: 404, description: revoke.problemResponses[404].description })
  @ApiResponse({ status: 500, description: revoke.problemResponses[500].description })
  @ApiResponse({ status: 503, description: revoke.problemResponses[503].description })
  @ResponseSchema(revoke.successResponses[200].schema)
  async revokeCustomerBusiness(
    @Param("workspaceId", new StandardSchemaPipe(revoke.pathSchema.shape.workspaceId)) rawWorkspaceId: string,
    @Param("businessId", new StandardSchemaPipe(revoke.pathSchema.shape.businessId)) rawBusinessId: string,
  ): Promise<OperatorCustomerV1Response> {
    try {
      return toOperatorCustomerResponse(await this.runner.run(this.revokeBusiness.execute({
        workspaceId: identifier(rawWorkspaceId),
        registeredBusinessId: identifier(rawBusinessId),
      })));
    } catch (error) {
      return translate(error);
    }
  }
}
