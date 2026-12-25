/** @module 책임: 값 받기 operation(`receiveMyAuctionValues`)의 세션 인가·입력 변환·응답과 application 실패를 HTTP 상태로 연결한다. */
import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myAuctionV1Operations, type ReceiveMyAuctionValuesCommand, type ReceiveMyAuctionValuesV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { ReceiveAuctionValues } from "../../application/receive-auction-values";
import { toReceivedValuesResponse } from "./received-values.presenter";

const operation = myAuctionV1Operations.receiveMyAuctionValues;

/**
 * guard는 app 계정(principal)까지 묻고, 어느 사업장이 받을 수 있는지와 이용권은 use case가 값 조회와 같은 판정으로 정한다. Origin 검사는 전역 guard가 한다
 * (ADR 0032 §9).
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class ReceivedValuesController {
  constructor(private readonly receiveValues: ReceiveAuctionValues, private readonly runner: EffectRunner) {}

  // 이미 받은 사업장이 다시 눌러도 새로 만들지 않으므로 201이 아니라 200이다.
  @Post(operation.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async receive(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("auctionId", new StandardSchemaPipe(operation.pathSchema.shape.auctionId)) auctionId: string,
    @Body(new StandardSchemaPipe(operation.bodySchema)) body: ReceiveMyAuctionValuesCommand,
  ): Promise<ReceiveMyAuctionValuesV1Response> {
    try {
      return toReceivedValuesResponse(await this.runner.run(this.receiveValues.execute({
        principal,
        auctionAttemptId: BigInt(auctionId),
        businessIds: body.businessIds.map(BigInt),
      })));
    } catch (error) {
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
