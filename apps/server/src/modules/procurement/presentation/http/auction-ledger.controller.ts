/** @module 책임: 공고 장부 operation 둘(사업장별·기관별)의 세션 인가·입력·응답과 application 실패를 HTTP 상태로 연결한다. */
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
import {
  auctionLedgerV1Operations,
  organizationAuctionLedgerMonths,
  type AuctionLedgerV1Response,
  type BusinessAuctionLedgerQuery,
  type OrganizationAuctionLedgerQuery,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden, RegisteredBusinessNotFound } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { DecideFirmNameDisclosure } from "../../application/firm-name-disclosure";
import { AuctionLedgerWindowInvalid, GetAuctionLedger, type AuctionLedgerScope } from "../../application/get-auction-ledger";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { kstMonth } from "../../domain/kst-month";
import { toAuctionLedgerResponse } from "./auction-ledger.presenter";

const businessOperation = auctionLedgerV1Operations.getBusinessAuctionLedger;
const organizationOperation = auctionLedgerV1Operations.getOrganizationAuctionLedger;

/**
 * 장부는 eatbid 값을 싣지만 이용권 판정(이용권 기간과 값 받는 업체)을 use case가 줄마다 하므로 guard는 app 계정까지만 묻는다 — 사장님 화면이
 * 부르는 조회다. 두 operation은 같은 `me` controller에 둔다: 같은 resource를 두 class가 나눠 가지면 guard를 한쪽만 바꾸는 일이 생긴다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: businessOperation.controllerPath, version: businessOperation.version ?? VERSION_NEUTRAL })
export class AuctionLedgerController {
  constructor(
    private readonly getAuctionLedger: GetAuctionLedger,
    private readonly runner: EffectRunner,
    private readonly firmNames: DecideFirmNameDisclosure,
  ) {}

  @Get(businessOperation.handlerPath)
  @ApiOperation({ operationId: businessOperation.operationId, summary: businessOperation.summary })
  @ApiResponse({ status: 200, description: businessOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: businessOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: businessOperation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: businessOperation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: businessOperation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: businessOperation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: businessOperation.problemResponses[503].description })
  @ResponseSchema(businessOperation.successResponses[200].schema)
  async findByBusiness(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("businessId", new StandardSchemaPipe(businessOperation.pathSchema.shape.businessId)) businessId: string,
    @Query(new StandardSchemaPipe(businessOperation.querySchema)) query: BusinessAuctionLedgerQuery,
  ): Promise<AuctionLedgerV1Response> {
    return this.run(principal, false, {
      kind: "business",
      registeredBusinessId: BigInt(businessId),
      fromMonth: kstMonth(query.fromMonth),
      throughMonth: kstMonth(query.throughMonth),
      withBeforePass: query.include === "before-pass",
    });
  }

  @Get(organizationOperation.handlerPath)
  @ApiOperation({ operationId: organizationOperation.operationId, summary: organizationOperation.summary })
  @ApiResponse({ status: 200, description: organizationOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: organizationOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: organizationOperation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: organizationOperation.problemResponses[403].description })
  @ApiResponse({ status: 404, description: organizationOperation.problemResponses[404].description })
  @ApiResponse({ status: 500, description: organizationOperation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: organizationOperation.problemResponses[503].description })
  @ResponseSchema(organizationOperation.successResponses[200].schema)
  async findByOrganization(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Param("organizationId", new StandardSchemaPipe(organizationOperation.pathSchema.shape.organizationId)) organizationId: string,
    @Query(new StandardSchemaPipe(organizationOperation.querySchema)) query: OrganizationAuctionLedgerQuery,
  ): Promise<AuctionLedgerV1Response> {
    return this.run(principal, query.include?.includes("name-state") ?? false, {
      kind: "organization",
      organizationId: BigInt(organizationId),
      months: organizationAuctionLedgerMonths,
      withWinner: query.include?.includes("winner") ?? false,
    });
  }

  private async run(principal: ResolvedPrincipal, includeState: boolean, scope: AuctionLedgerScope): Promise<AuctionLedgerV1Response> {
    try {
      const record = await this.runner.run(this.getAuctionLedger.execute({
        workspaceId: principal.workspace.workspaceId,
        scope,
      }));
      const winners = record.rows.flatMap((row) => row.winner ? [row.winner.supplierPartyId] : []);
      const disclosure = await this.firmNames.forPrincipal(principal, winners);
      return toAuctionLedgerResponse(record, { disclosure, includeState });
    } catch (error) {
      if (error instanceof AuctionLedgerWindowInvalid) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof RegisteredBusinessNotFound) throw new NotFoundException({ code: "NOT_FOUND" });
      if (error instanceof OrganizationNotFound) throw new NotFoundException({ code: "ORGANIZATION_NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
