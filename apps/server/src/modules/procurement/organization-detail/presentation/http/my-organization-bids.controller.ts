/**
 * @module 책임: 이 학교에 내 사업장마다 넣은 값(`listMyOrganizationBids`)의 계정 인가·입력·응답과 application 실패(없는 기관 404·의존성 503)를 HTTP로 잇는다(#1612).
 */
import { Controller, Get, NotFoundException, Param, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myOrganizationV1Operations, type MyOrganizationBidsV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { OrganizationNotFound } from "../../../application/organization-not-found";
import { ListMyOrganizationBids } from "../../application/list-my-organization-bids";
import { toMyOrganizationBidsResponse } from "./organization-round-history.presenter";

const operation = myOrganizationV1Operations.listMyOrganizationBids;

/** 계정의 사업장 범위로 읽는 개인 응답이라 app 계정까지 묻는다. 사업장 id를 받지 않으므로 남의 사업장을 물을 길이 없다. */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyOrganizationBidsController {
  constructor(private readonly listBids: ListMyOrganizationBids, private readonly runner: EffectRunner) {}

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
  async list(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("organizationId", new StandardSchemaPipe(operation.pathSchema.shape.organizationId)) organizationId: string,
  ): Promise<MyOrganizationBidsV1Response> {
    try {
      return toMyOrganizationBidsResponse(await this.runner.run(this.listBids.execute({
        workspaceId: principal.workspace.workspaceId,
        organizationId: BigInt(organizationId),
      })));
    } catch (error) {
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
