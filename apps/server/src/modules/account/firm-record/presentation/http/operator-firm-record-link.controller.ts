/** @module 책임: 투찰 기록 링크 읽기, 만들기, 끄기 HTTP 계약을 운영자 인가, use case, 공개 응답으로 잇는다(ADR 0163). */
import { Controller, Delete, Get, Param, Put, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  operatorFirmRecordLinkV1Operations,
  type IssueOperatorFirmRecordLinkOutcome,
  type OperatorFirmRecordLinkV1Response,
} from "@eatbid/contracts";
import type { Effect } from "effect";

import { CurrentPrincipal } from "../../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../../platform/auth/principal-reader";
import { OperatorGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { FirmRecordUnavailable } from "../../application/firm-record-failures";
import { ManageFirmRecordLink } from "../../application/manage-firm-record-link";
import { toIssueOutcome, toRecordLinkResponse } from "./firm-record.presenter";

const read = operatorFirmRecordLinkV1Operations.getOperatorFirmRecordLink;
const issue = operatorFirmRecordLinkV1Operations.issueOperatorFirmRecordLink;
const revoke = operatorFirmRecordLinkV1Operations.revokeOperatorFirmRecordLink;

const supplierPartyIdPipe = new StandardSchemaPipe(read.pathSchema.shape.supplierPartyId);

/** 운영자 전용이다. 링크 값은 로그인 없이 기록을 여는 열쇠라 클래스 전체에 guard를 둔다. 만들고 끈 사람은 guard가 해소한 principal이다. */
@UseGuards(OperatorGuard)
@Controller({ path: read.controllerPath, version: read.version ?? VERSION_NEUTRAL })
export class OperatorFirmRecordLinkController {
  constructor(
    private readonly links: ManageFirmRecordLink,
    private readonly runner: EffectRunner,
  ) {}

  @Get(read.handlerPath)
  @ApiOperation({ operationId: read.operationId, summary: read.summary })
  @ApiResponse({ status: 200, description: read.successResponses[200].description })
  @ApiResponse({ status: 400, description: read.problemResponses[400].description })
  @ApiResponse({ status: 401, description: read.problemResponses[401].description })
  @ApiResponse({ status: 403, description: read.problemResponses[403].description })
  @ApiResponse({ status: 500, description: read.problemResponses[500].description })
  @ApiResponse({ status: 503, description: read.problemResponses[503].description })
  @ResponseSchema(read.successResponses[200].schema)
  async readLink(@Param("supplierPartyId", supplierPartyIdPipe) rawId: string): Promise<OperatorFirmRecordLinkV1Response> {
    return toRecordLinkResponse(await this.run(this.links.read(BigInt(rawId))));
  }

  @Put(issue.handlerPath)
  @ApiOperation({ operationId: issue.operationId, summary: issue.summary })
  @ApiResponse({ status: 200, description: issue.successResponses[200].description })
  @ApiResponse({ status: 400, description: issue.problemResponses[400].description })
  @ApiResponse({ status: 401, description: issue.problemResponses[401].description })
  @ApiResponse({ status: 403, description: issue.problemResponses[403].description })
  @ApiResponse({ status: 500, description: issue.problemResponses[500].description })
  @ApiResponse({ status: 503, description: issue.problemResponses[503].description })
  @ResponseSchema(issue.successResponses[200].schema)
  async issueLink(
    @Param("supplierPartyId", supplierPartyIdPipe) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<IssueOperatorFirmRecordLinkOutcome> {
    return toIssueOutcome(await this.run(this.links.issue({ supplierPartyId: BigInt(rawId), principalId: principal.principalId })));
  }

  @Delete(revoke.handlerPath)
  @ApiOperation({ operationId: revoke.operationId, summary: revoke.summary })
  @ApiResponse({ status: 200, description: revoke.successResponses[200].description })
  @ApiResponse({ status: 400, description: revoke.problemResponses[400].description })
  @ApiResponse({ status: 401, description: revoke.problemResponses[401].description })
  @ApiResponse({ status: 403, description: revoke.problemResponses[403].description })
  @ApiResponse({ status: 500, description: revoke.problemResponses[500].description })
  @ApiResponse({ status: 503, description: revoke.problemResponses[503].description })
  @ResponseSchema(revoke.successResponses[200].schema)
  async revokeLink(
    @Param("supplierPartyId", supplierPartyIdPipe) rawId: string,
    @CurrentPrincipal() principal: ResolvedPrincipal,
  ): Promise<OperatorFirmRecordLinkV1Response> {
    return toRecordLinkResponse(await this.run(this.links.revoke({ supplierPartyId: BigInt(rawId), principalId: principal.principalId })));
  }

  private async run<A>(effect: Effect.Effect<A, FirmRecordUnavailable>): Promise<A> {
    try {
      return await this.runner.run(effect);
    } catch (error) {
      // 원인을 함께 넘겨야 오류 필터가 로그에 남긴다.
      if (error instanceof FirmRecordUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      throw error;
    }
  }
}
