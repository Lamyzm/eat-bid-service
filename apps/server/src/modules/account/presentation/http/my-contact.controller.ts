/** @module 책임: 고객이 읽는 운영자 연락처와 내 계정 전화번호의 조회·교체 HTTP 계약을 use case와 공개 응답으로 잇는다(#401). */
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Put,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myContactV1Operations,
  type MyContactPhoneV1Response,
  type MyOperatorContactV1Response,
  type PutMyContactPhoneCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { WorkspaceRoleForbidden } from "../../application/account-repository";
import { ContactDependencyUnavailable } from "../../application/contact-repository";
import { GetMyContactPhone, GetMyOperatorContact, ReplaceMyContactPhone } from "../../application/manage-contacts";
import { toMyContactPhoneResponse, toMyOperatorContactResponse } from "./contact.presenter";

const readOperator = myContactV1Operations.getMyOperatorContact;
const readPhone = myContactV1Operations.getMyContactPhone;
const replacePhone = myContactV1Operations.putMyContactPhone;

function translate(error: unknown): never {
  if (error instanceof ContactDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  if (error instanceof WorkspaceRoleForbidden) throw new ForbiddenException();
  throw error;
}

/**
 * 로그인한 계정이면 이용권이 없어도 운영자 연락처를 읽는다 — `입금 확인 전` 고객이 계좌와 번호를 봐야 입금할 수 있다(ADR 0089 결정 7).
 * 확장 패널도 같은 세션으로 이 경로를 부른다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: readOperator.controllerPath, version: readOperator.version ?? VERSION_NEUTRAL })
export class MyContactController {
  constructor(
    private readonly getOperatorContact: GetMyOperatorContact,
    private readonly getPhone: GetMyContactPhone,
    private readonly replacePhoneUseCase: ReplaceMyContactPhone,
    private readonly runner: EffectRunner,
  ) {}

  @Get(readOperator.handlerPath)
  @ApiOperation({ operationId: readOperator.operationId, summary: readOperator.summary })
  @ApiResponse({ status: 200, description: readOperator.successResponses[200].description })
  @ApiResponse({ status: 401, description: readOperator.problemResponses[401].description })
  @ApiResponse({ status: 403, description: readOperator.problemResponses[403].description })
  @ApiResponse({ status: 500, description: readOperator.problemResponses[500].description })
  @ApiResponse({ status: 503, description: readOperator.problemResponses[503].description })
  @ResponseSchema(readOperator.successResponses[200].schema)
  async readOperatorContact(): Promise<MyOperatorContactV1Response> {
    try {
      return toMyOperatorContactResponse(await this.runner.run(this.getOperatorContact.execute()));
    } catch (error) {
      return translate(error);
    }
  }

  @Get(readPhone.handlerPath)
  @ApiOperation({ operationId: readPhone.operationId, summary: readPhone.summary })
  @ApiResponse({ status: 200, description: readPhone.successResponses[200].description })
  @ApiResponse({ status: 401, description: readPhone.problemResponses[401].description })
  @ApiResponse({ status: 403, description: readPhone.problemResponses[403].description })
  @ApiResponse({ status: 500, description: readPhone.problemResponses[500].description })
  @ApiResponse({ status: 503, description: readPhone.problemResponses[503].description })
  @ResponseSchema(readPhone.successResponses[200].schema)
  async readPhone(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<MyContactPhoneV1Response> {
    try {
      return toMyContactPhoneResponse(await this.runner.run(this.getPhone.execute(principal)));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(replacePhone.handlerPath)
  @ApiOperation({ operationId: replacePhone.operationId, summary: replacePhone.summary })
  @ApiResponse({ status: 200, description: replacePhone.successResponses[200].description })
  @ApiResponse({ status: 400, description: replacePhone.problemResponses[400].description })
  @ApiResponse({ status: 401, description: replacePhone.problemResponses[401].description })
  @ApiResponse({ status: 403, description: replacePhone.problemResponses[403].description })
  @ApiResponse({ status: 500, description: replacePhone.problemResponses[500].description })
  @ApiResponse({ status: 503, description: replacePhone.problemResponses[503].description })
  @ResponseSchema(replacePhone.successResponses[200].schema)
  async replacePhone(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(replacePhone.bodySchema)) body: PutMyContactPhoneCommand,
  ): Promise<MyContactPhoneV1Response> {
    try {
      return toMyContactPhoneResponse(
        await this.runner.run(this.replacePhoneUseCase.execute({ principal, phoneNumber: body.phoneNumber })),
      );
    } catch (error) {
      return translate(error);
    }
  }
}
