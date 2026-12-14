/**
 * @module 책임: `내 지역 다른 공고` operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·사라진 쪽 키 400·의존성 503)를 HTTP로 잇는다.
 */
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import { myAreaAwardsV1Operations, type MyAreaAwardsQuery, type MyAreaAwardsV1Response } from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { AreaAwardsCursorNotFound, ListMyAreaAwards } from "../../application/area-awards";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toMyAreaAwardsResponse } from "./area-awards.presenter";

const operation = myAreaAwardsV1Operations.listMyAreaAwards;

/**
 * 낙찰 업체 실명과 결과만 싣고 eatbid 값은 싣지 않으므로 guard는 app 계정까지만 묻는다. 이용권이 없는 계정도 같은 줄을 본다 — 이 탭은 공개
 * 낙찰 사실을 계정 지역으로 거른 것이다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: operation.controllerPath, version: operation.version ?? VERSION_NEUTRAL })
export class MyAreaAwardsController {
  constructor(private readonly listAreaAwards: ListMyAreaAwards, private readonly runner: EffectRunner) {}

  @Get(operation.handlerPath)
  @ApiOperation({ operationId: operation.operationId, summary: operation.summary })
  @ApiResponse({ status: 200, description: operation.successResponses[200].description })
  @ApiResponse({ status: 400, description: operation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: operation.problemResponses[401].description })
  @ApiResponse({ status: 403, description: operation.problemResponses[403].description })
  @ApiResponse({ status: 500, description: operation.problemResponses[500].description })
  @ApiResponse({ status: 503, description: operation.problemResponses[503].description })
  @ResponseSchema(operation.successResponses[200].schema)
  async list(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(operation.querySchema)) query: MyAreaAwardsQuery,
  ): Promise<MyAreaAwardsV1Response> {
    try {
      return toMyAreaAwardsResponse(await this.runner.run(this.listAreaAwards.execute({
        workspaceId: principal.workspace.workspaceId,
        query: {
          businessIds: query.businessId === undefined ? null : [...new Set(query.businessId.map((value) => BigInt(value)))],
          searchText: query.q ?? null,
          cursor: query.cursor === undefined ? null : BigInt(query.cursor),
        },
      })));
    } catch (error) {
      if (error instanceof RegisteredBusinessForbidden) throw new ForbiddenException();
      if (error instanceof AreaAwardsCursorNotFound) throw new BadRequestException({ code: "VALIDATION_ERROR" });
      if (error instanceof ProcurementDependencyUnavailable) throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      throw error;
    }
  }
}
