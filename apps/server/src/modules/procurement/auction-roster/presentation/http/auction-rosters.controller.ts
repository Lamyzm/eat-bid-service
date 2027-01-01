/** @module 책임: 여러 공고의 명단(`listAuctionRosters`)의 로그인 인가·입력 변환·응답과 의존성 실패(503)를 HTTP로 잇는다(#1245). */
import { Controller, Get, Query, ServiceUnavailableException, UseGuards, VERSION_NEUTRAL } from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { auctionRostersV1Operations, type AuctionRostersQuery, type AuctionRostersV1Response } from "@eatbid/contracts";

import { ProviderSessionGuard } from "../../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../../platform/http/standard-schema.pipe";
import { ProcurementDependencyUnavailable } from "../../../application/failures";
import { ListAuctionRosters } from "../../application/list-auction-rosters";
import { toAuctionRostersResponse } from "./auction-rosters.presenter";

const rosters = auctionRostersV1Operations.listAuctionRosters;

/**
 * eaT가 공개한 명단이라 공고 명단 하나와 같은 로그인 경계다(ADR 0032 §5). 이용권과 상관없다(#1245 결정). 고객 배정·eatbid 값은 싣지 않는다.
 */
@UseGuards(ProviderSessionGuard)
@Controller({ path: rosters.controllerPath, version: rosters.version ?? VERSION_NEUTRAL })
export class AuctionRostersController {
  constructor(private readonly listRosters: ListAuctionRosters, private readonly runner: EffectRunner) {}

  @Get(rosters.handlerPath)
  @ApiOperation({ operationId: rosters.operationId, summary: rosters.summary })
  @ApiResponse({ status: 200, description: rosters.successResponses[200].description })
  @ApiResponse({ status: 400, description: rosters.problemResponses[400].description })
  @ApiResponse({ status: 401, description: rosters.problemResponses[401].description })
  @ApiResponse({ status: 500, description: rosters.problemResponses[500].description })
  @ApiResponse({ status: 503, description: rosters.problemResponses[503].description })
  @ResponseSchema(rosters.successResponses[200].schema)
  async list(@Query(new StandardSchemaPipe(rosters.querySchema)) query: AuctionRostersQuery): Promise<AuctionRostersV1Response> {
    try {
      // id는 계약이 양의 10진 문자열로 이미 검증했다.
      const record = await this.runner.run(this.listRosters.execute(query.ids.map((id) => BigInt(id))));
      return toAuctionRostersResponse(record, { belowFloor: query.include?.includes("below-floor") === true });
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
