/** @module 책임: 내 광고성 정보 수신 동의 조회·교체와 첫 화면 한 번 조회·기록의 HTTP 계약을 use case와 공개 응답으로 잇는다(#1090). */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  mySignupConsentV1Operations,
  type MyMarketingConsentV1Response,
  type MyWelcomeV1Response,
  type PutMyMarketingConsentCommand,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { AccountDependencyUnavailable } from "../../application/account-repository";
import {
  GetMyMarketingConsent,
  GetMyWelcome,
  MarkWelcomed,
  ReplaceMyMarketingConsent,
} from "../../application/manage-signup-consent";
import { toMyMarketingConsentResponse, toMyWelcomeResponse } from "./signup-consent.presenter";

const readMarketing = mySignupConsentV1Operations.getMyMarketingConsent;
const replaceMarketing = mySignupConsentV1Operations.putMyMarketingConsent;
const readWelcome = mySignupConsentV1Operations.getMyWelcome;
const markWelcome = mySignupConsentV1Operations.markWelcomed;

function translate(error: unknown): never {
  if (error instanceof AccountDependencyUnavailable) {
    throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  }
  throw error;
}

/** 이용권이 없는 계정도 부른다 — 가입 직후 첫 화면과 `내 계정 → 연락·알림`은 이용권 전에 열린다(ADR 0089). */
@UseGuards(PrincipalGuard)
@Controller({ path: readMarketing.controllerPath, version: readMarketing.version ?? VERSION_NEUTRAL })
export class MySignupConsentController {
  constructor(
    private readonly getMarketing: GetMyMarketingConsent,
    private readonly replaceMarketingUseCase: ReplaceMyMarketingConsent,
    private readonly getWelcome: GetMyWelcome,
    private readonly markWelcomedUseCase: MarkWelcomed,
    private readonly runner: EffectRunner,
  ) {}

  @Get(readMarketing.handlerPath)
  @ApiOperation({ operationId: readMarketing.operationId, summary: readMarketing.summary })
  @ApiResponse({ status: 200, description: readMarketing.successResponses[200].description })
  @ApiResponse({ status: 401, description: readMarketing.problemResponses[401].description })
  @ApiResponse({ status: 403, description: readMarketing.problemResponses[403].description })
  @ApiResponse({ status: 500, description: readMarketing.problemResponses[500].description })
  @ApiResponse({ status: 503, description: readMarketing.problemResponses[503].description })
  @ResponseSchema(readMarketing.successResponses[200].schema)
  async readMarketingConsent(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<MyMarketingConsentV1Response> {
    try {
      return toMyMarketingConsentResponse(await this.runner.run(this.getMarketing.execute(principal)));
    } catch (error) {
      return translate(error);
    }
  }

  @Put(replaceMarketing.handlerPath)
  @ApiOperation({ operationId: replaceMarketing.operationId, summary: replaceMarketing.summary })
  @ApiResponse({ status: 200, description: replaceMarketing.successResponses[200].description })
  @ApiResponse({ status: 400, description: replaceMarketing.problemResponses[400].description })
  @ApiResponse({ status: 401, description: replaceMarketing.problemResponses[401].description })
  @ApiResponse({ status: 403, description: replaceMarketing.problemResponses[403].description })
  @ApiResponse({ status: 500, description: replaceMarketing.problemResponses[500].description })
  @ApiResponse({ status: 503, description: replaceMarketing.problemResponses[503].description })
  @ResponseSchema(replaceMarketing.successResponses[200].schema)
  async replaceMarketingConsent(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Body(new StandardSchemaPipe(replaceMarketing.bodySchema)) body: PutMyMarketingConsentCommand,
  ): Promise<MyMarketingConsentV1Response> {
    try {
      return toMyMarketingConsentResponse(
        await this.runner.run(this.replaceMarketingUseCase.execute({ principal, granted: body.granted })),
      );
    } catch (error) {
      return translate(error);
    }
  }

  @Get(readWelcome.handlerPath)
  @ApiOperation({ operationId: readWelcome.operationId, summary: readWelcome.summary })
  @ApiResponse({ status: 200, description: readWelcome.successResponses[200].description })
  @ApiResponse({ status: 401, description: readWelcome.problemResponses[401].description })
  @ApiResponse({ status: 403, description: readWelcome.problemResponses[403].description })
  @ApiResponse({ status: 500, description: readWelcome.problemResponses[500].description })
  @ApiResponse({ status: 503, description: readWelcome.problemResponses[503].description })
  @ResponseSchema(readWelcome.successResponses[200].schema)
  async readWelcome(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<MyWelcomeV1Response> {
    try {
      return toMyWelcomeResponse(await this.runner.run(this.getWelcome.execute(principal)));
    } catch (error) {
      return translate(error);
    }
  }

  @Post(markWelcome.handlerPath)
  @HttpCode(204)
  @ApiOperation({ operationId: markWelcome.operationId, summary: markWelcome.summary })
  @ApiResponse({ status: 204, description: markWelcome.successResponses[204].description })
  @ApiResponse({ status: 401, description: markWelcome.problemResponses[401].description })
  @ApiResponse({ status: 403, description: markWelcome.problemResponses[403].description })
  @ApiResponse({ status: 500, description: markWelcome.problemResponses[500].description })
  @ApiResponse({ status: 503, description: markWelcome.problemResponses[503].description })
  async markWelcomed(@CurrentPrincipal() principal: ResolvedPrincipal): Promise<void> {
    try {
      await this.runner.run(this.markWelcomedUseCase.execute(principal));
    } catch (error) {
      translate(error);
    }
  }
}
