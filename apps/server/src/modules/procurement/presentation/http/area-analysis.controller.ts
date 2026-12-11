/** @module 책임: 심화 분석 operation의 세션 인가·입력·응답과 application 실패를 HTTP 상태로 연결한다. */
import {
  BadRequestException,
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
import { areaAnalysisV1Operations, type AreaAnalysisQuery, type AreaAnalysisV1Response } from "@eatbid/contracts";
import { bidRate, canonicalDecimal } from "@eatbid/domain";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { DecideFirmNameDisclosure } from "../../application/firm-name-disclosure";
import { AuctionLedgerWindowInvalid } from "../../application/get-auction-ledger";
import { EligibilityAreaNotFound, GetAreaAnalysis } from "../../application/get-area-analysis";
import { kstMonth } from "../../domain/kst-month";
import { toAreaAnalysisResponse } from "./area-analysis.presenter";

const operation = areaAnalysisV1Operations.getBusinessAreaAnalysis;

/** 사장님 화면이 부르는 조회라 guard는 app 계정까지만 묻는다. 사업장 소유는 use case가 사실 조회보다 먼저 판정한다. */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class AreaAnalysisController {
  constructor(
    private readonly getAreaAnalysis: GetAreaAnalysis,
    private readonly runner: EffectRunner,
    private readonly firmNames: DecideFirmNameDisclosure,
  ) {}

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
    @Query(new StandardSchemaPipe(operation.querySchema)) query: AreaAnalysisQuery,
  ): Promise<AreaAnalysisV1Response> {
    try {
      const record = await this.runner.run(this.getAreaAnalysis.execute({
        workspaceId: principal.workspace.workspaceId,
        registeredBusinessId: BigInt(businessId),
        fromMonth: kstMonth(query.fromMonth),
        throughMonth: kstMonth(query.throughMonth),
        floorRate: bidRate(canonicalDecimal(query.floorRate, 3)),
        eligibilityAreaId: query.eligibilityAreaId === undefined ? null : BigInt(query.eligibilityAreaId),
        explore: query.include?.includes("explore") ?? false,
      }));
      const disclosure = await this.firmNames.forPrincipal(principal, [
        ...record.rows.flatMap((row) => row.winner ? [row.winner.supplierPartyId] : []),
        ...record.firms.map((firm) => firm.supplierPartyId),
      ]);
      return toAreaAnalysisResponse(record, { disclosure, includeState: query.include?.includes("name-state") ?? false });
    } catch (error) {
      if (error instanceof AuctionLedgerWindowInvalid) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof RegisteredBusinessNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof EligibilityAreaNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        // 원인을 붙여야 필터가 분류형으로 남긴다. 응답 본문에는 실리지 않는다(#445).
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: error });
      }
      throw error;
    }
  }
}
