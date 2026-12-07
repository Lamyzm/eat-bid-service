/** @module 책임: 사업장 eaT 관측 남기기 operation의 세션 인가·입력 변환·응답과 application 실패를 HTTP 상태로 연결한다. */
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  myBusinessEatObservationV1Operations,
  type RecordBusinessEatObservationCommand,
  type RecordBusinessEatObservationV1Response,
} from "@eatbid/contracts";
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { RecordBusinessEatObservation } from "../../application/record-business-eat-observation";

const operation = myBusinessEatObservationV1Operations.recordMyBusinessEatObservation;

/**
 * guard는 app 계정(principal)까지 묻고, 어느 사업장에 남길 수 있는지는 use case가 등록 소유로 정한다. Origin 검사는 전역 guard가
 * 한다(ADR 0032 §9) — 확장 origin이 허용 목록에 없으면 여기 오기 전에 403이다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class BusinessEatObservationController {
  constructor(private readonly recordObservation: RecordBusinessEatObservation, private readonly runner: EffectRunner) {}

  // 같은 관측을 다시 보내도 새 자원을 만들지 않으므로(한 줄의 시각만 고침) 201이 아니라 200이다.
  @Post(operation.handlerPath)
  @HttpCode(200)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: operation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async record(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(operation.pathSchema.shape.businessId)) businessId: string,
    @Body(new StandardSchemaPipe(operation.bodySchema)) body: RecordBusinessEatObservationCommand,
  ): Promise<RecordBusinessEatObservationV1Response> {
    let submittedAmount: Money | null;
    try {
      // 계약 검증 뒤에도 domain 변환은 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      submittedAmount = body.submittedAmount === null ? null : krw(canonicalDecimal(body.submittedAmount.amount, 2));
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return await this.runner.run(this.recordObservation.execute({
        principal,
        registeredBusinessId: BigInt(businessId),
        bidNo: body.bidNo,
        ability: body.ability,
        submittedAmount,
      }));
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
