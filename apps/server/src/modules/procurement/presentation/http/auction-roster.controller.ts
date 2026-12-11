/** @module 책임: 회차 명단 operation의 입력·응답과 application 실패를 HTTP 상태로 연결한다. */
import { BadRequestException, Controller, Get, NotFoundException, Param, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { auctionV1Operations, type AuctionRosterV1Response } from "@eatbid/contracts";
import type { z } from "zod";
import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { DecideFirmNameDisclosure } from "../../application/firm-name-disclosure";
import { GetAuctionRoster } from "../../application/get-auction-roster";
import { AuctionNotFound } from "../../application/find-auction";
import { auctionId } from "../../domain/auction-id";
import { toAuctionRosterResponse } from "./auction-roster.presenter";

const operation = auctionV1Operations.roster;
/**
 * 공고 판단 재료는 로그인해야 열린다. class에 붙이는 이유는 이 controller에 새 handler가 붙을 때
 * decorator를 빠뜨리면 그 하나만 조용히 공개되기 때문이다. 명단은 다른 업체 이름을 싣고 그 이름을 요청한 계정의 이용권·자기 업체·
 * 정정 닫힘으로 가리므로(ADR 0099 결정 6·7) 요구 수준은 app 계정까지 묻는 `principal`이다 — ADR 0032 §5의 `provider_session`
 * 에서 한 칸 올렸다(#681). 확장과 옛 화면은 이 경로를 부르지 않는다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class AuctionRosterController {
  constructor(
    private readonly getRoster: GetAuctionRoster,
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
    @Param("auctionId", new StandardSchemaPipe(operation.pathSchema.shape.auctionId)) rawId: string,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: z.output<typeof operation.querySchema>,
  ): Promise<AuctionRosterV1Response> {
    let id: bigint;
    let revisionId: bigint | null;
    try {
      // 양의 bigint 검증 뒤에도 변환 실패는 입력 오류로 닫아 숫자 정밀도 우회 경로를 없앤다.
      id = BigInt(rawId);
      revisionId = query.revisionId === undefined ? null : BigInt(query.revisionId);
    } catch { throw new BadRequestException({ code: "VALIDATION_ERROR" }); }
    try {
      // use case는 내부 record를 돌려주고 wire 직렬화는 presenter가 한다(ADR 0045 결정 1).
      const record = await this.runner.run(this.getRoster.execute({ auctionId: auctionId(id), revisionId }));
      const disclosure = await this.firmNames.forPrincipal(principal, record.rows.map((row) => row.supplierPartyId));
      return toAuctionRosterResponse(record, { disclosure, includeState: query.include?.includes("name-state") ?? false });
    } catch (error) {
      if (error instanceof AuctionNotFound) throw new NotFoundException({ code: "AUCTION_NOT_FOUND" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      // 무결성 실패는 503 재시도로 숨기지 않고 전역 결함 필터가 500으로 보고한다.
      throw error;
    }
  }
}
