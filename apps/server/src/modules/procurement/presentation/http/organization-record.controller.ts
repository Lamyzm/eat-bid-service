/** @module 책임: 학교 상세 `이 학교에서 내 성적`(`getMyOrganizationRecord`)의 세션 인가·입력·응답과 application 실패를 HTTP로 잇는다. */
import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myOrganizationV1Operations, type MyOrganizationRecordV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { GetMyOrganizationRecord } from "../../application/organization-record";
import { toMyOrganizationRecordResponse } from "./organization-detail.presenter";

const operation = myOrganizationV1Operations.getMyOrganizationRecord;

/**
 * 계정의 사업장 범위로 기관 장부를 세는 개인 응답이라 app 계정까지 묻는다 — 기관 장부와 같은 guard다. 남의 워크스페이스 사업장은 장부가
 * 처음부터 읽지 않는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class OrganizationRecordController {
  constructor(private readonly getRecord: GetMyOrganizationRecord, private readonly runner: EffectRunner) {}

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
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("organizationId", new StandardSchemaPipe(operation.pathSchema.shape.organizationId)) organizationId: string,
  ): Promise<MyOrganizationRecordV1Response> {
    try {
      return toMyOrganizationRecordResponse(await this.runner.run(this.getRecord.execute({
        workspaceId: principal.workspace.workspaceId,
        organizationId: BigInt(organizationId),
      })));
    } catch (error) {
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      // 기관 범위 장부는 사업장 id를 받지 않아 아래 둘이 나올 길이 없다. 나오면 장부와 같은 뜻으로 닫는다.
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof RegisteredBusinessNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
