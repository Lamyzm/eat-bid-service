/** @module 책임: 사업장 하나·eaT 공고 하나 값 operation의 세션 인가·입력·응답과 application 실패를 HTTP 상태로 연결한다. */
import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myBusinessBidValueV1Operations, type BusinessBidValueQuery, type BusinessBidValueV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetBusinessBidValue } from "../../application/get-business-bid-value";
import { toBusinessBidValueResponse } from "./business-bid-value.presenter";

const operation = myBusinessBidValueV1Operations.getMyBusinessBidValue;

/**
 * 오늘 투찰과 같은 값을 내므로 같은 인가를 받는다 — guard는 app 계정(principal)까지 묻고, 값의 권한은 use case가 등록 소유·학습 맞춤
 * 스위치·공고 배정(ADR 0071 결정 9)으로 정한다. 두 controller의 guard는 함께 바꾼다 — 하나만 바꾸면 같은 값이 한쪽 화면에서만 열린다.
 * 등록 사업장 controller(`me` resource)와 나눈 까닭: class 단위 guard를 handler마다 바꿔 달다 하나를 빠뜨리면 그 handler가 넓게 열린다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class BusinessBidValueController {
  constructor(private readonly getBusinessBidValue: GetBusinessBidValue, private readonly runner: EffectRunner) {}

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
    @Param("businessId", new StandardSchemaPipe(operation.pathSchema.shape.businessId)) businessId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: BusinessBidValueQuery,
  ): Promise<BusinessBidValueV1Response> {
    try {
      return toBusinessBidValueResponse(await this.runner.run(this.getBusinessBidValue.execute({
        principal,
        registeredBusinessId: BigInt(businessId),
        bidNo: query.bidNo,
        includeValueModels: query.include?.includes("value-models") ?? false,
      })), {
        businessValue: query.include?.includes("business-value") ?? false,
        auctionContext: query.include?.includes("auction-context") ?? false,
        notReceived: query.include?.includes("not-received") ?? false,
      });
    } catch (error) {
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof RegisteredBusinessNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
