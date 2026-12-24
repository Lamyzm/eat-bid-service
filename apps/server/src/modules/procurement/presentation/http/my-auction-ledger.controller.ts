/**
 * @module 책임: 결과 화면 `내 공고`의 계정 단위 장부·바뀐 줄 두 operation의 세션 인가·입력·응답과 application 실패(남의 사업장 403·조건 400·의존성
 * 503)를 HTTP로 잇는다.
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
import {
  myAuctionLedgerV1Operations,
  type MyAuctionLedgerArrivalsQuery,
  type MyAuctionLedgerArrivalsV1Response,
  type MyAuctionLedgerQuery,
  type MyAuctionLedgerV1Response,
} from "@eatbid/contracts";

import { CurrentPrincipal } from "../../../../platform/auth/principal.decorator";
import type { ResolvedPrincipal } from "../../../../platform/auth/principal-reader";
import { PrincipalGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetMyAuctionLedger, MyAuctionLedgerQueryInvalid } from "../../application/my-auction-ledger";
import { ListMyAuctionLedgerArrivals } from "../../application/my-auction-ledger-arrivals";
import { kstDate } from "../../domain/kst-day";
import { kstMonth } from "../../domain/kst-month";
import { toMyAuctionLedgerArrivalsResponse, toMyAuctionLedgerResponse } from "./my-auction-ledger.presenter";

const ledger = myAuctionLedgerV1Operations.getMyAuctionLedger;
const arrivals = myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals;

/** 남의 사업장은 403이다. 사업장이 있는지 없는지를 404로 가르지 않는다 — 남의 사업장 id가 있는지 알아낼 길이 된다. */
function httpFailure(error: unknown): unknown {
  if (error instanceof RegisteredBusinessForbidden) return new ForbiddenException();
  if (error instanceof MyAuctionLedgerQueryInvalid) return new BadRequestException({ code: "VALIDATION_ERROR" });
  if (error instanceof ProcurementDependencyUnavailable) return new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
  return error;
}

/** id는 계약이 양의 10진 문자열로 이미 검증했다. 중복은 한 번으로 접는다. */
function ids(values: readonly string[] | undefined): bigint[] | null {
  return values === undefined ? null : [...new Set(values.map((value) => BigInt(value)))];
}

function cursorOf(text: string | undefined): { auctionAttemptId: bigint; registeredBusinessId: bigint } | null {
  if (text === undefined) return null;
  const [auction, business] = text.split("-");
  return { auctionAttemptId: BigInt(auction!), registeredBusinessId: BigInt(business!) };
}

/**
 * 장부는 eatbid 값을 싣지만 이용권 판정을 use case가 줄마다 하므로 guard는 app 계정까지만 묻는다 — 사업장별 장부와 같다. 두 operation은 같은
 * controller에 둔다: 같은 resource를 두 class가 나눠 가지면 guard를 한쪽만 바꾸는 일이 생긴다.
 */
@UseGuards(PrincipalGuard)
@Controller({ path: ledger.controllerPath, version: ledger.version ?? VERSION_NEUTRAL })
export class MyAuctionLedgerController {
  constructor(
    private readonly getLedger: GetMyAuctionLedger,
    private readonly listArrivals: ListMyAuctionLedgerArrivals,
    private readonly runner: EffectRunner,
  ) {}

  @Get(ledger.handlerPath)
  @ApiOperation({ operationId: ledger.operationId, summary: ledger.summary })
  @ApiResponse({ status: 200, description: ledger.successResponses[200].description })
  @ApiResponse({ status: 400, description: ledger.problemResponses[400].description })
  @ApiResponse({ status: 401, description: ledger.problemResponses[401].description })
  @ApiResponse({ status: 403, description: ledger.problemResponses[403].description })
  @ApiResponse({ status: 500, description: ledger.problemResponses[500].description })
  @ApiResponse({ status: 503, description: ledger.problemResponses[503].description })
  @ResponseSchema(ledger.successResponses[200].schema)
  async ledger(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(ledger.querySchema)) query: MyAuctionLedgerQuery,
  ): Promise<MyAuctionLedgerV1Response> {
    try {
      return toMyAuctionLedgerResponse(await this.runner.run(this.getLedger.execute({
        workspaceId: principal.workspace.workspaceId,
        query: {
          month: query.month === undefined ? null : kstMonth(query.month),
          // 날짜는 계약이 `YYYY-MM-DD`와 고른 달 안인지를 이미 검증했다.
          day: query.day === undefined ? null : kstDate(query.day),
          businessIds: ids(query.businessId),
          result: query.result ?? null,
          searchText: query.q ?? null,
          cursor: cursorOf(query.cursor),
          ids: ids(query.ids),
          includeBeforeOpening: query.include?.includes("before-opening") === true,
          includeBeforePass: query.include?.includes("before-pass") === true,
          includeOpeningDay: query.include?.includes("opening-day") === true,
          includeReplay: query.include?.includes("replay") === true,
        },
      })), {
        winnerParty: query.include?.includes("winner-party") === true,
        item: query.include?.includes("item") === true,
        collected: query.include?.includes("collected") === true,
      });
    } catch (error) {
      throw httpFailure(error);
    }
  }

  @Get(arrivals.handlerPath)
  @ApiOperation({ operationId: arrivals.operationId, summary: arrivals.summary })
  @ApiResponse({ status: 200, description: arrivals.successResponses[200].description })
  @ApiResponse({ status: 400, description: arrivals.problemResponses[400].description })
  @ApiResponse({ status: 401, description: arrivals.problemResponses[401].description })
  @ApiResponse({ status: 403, description: arrivals.problemResponses[403].description })
  @ApiResponse({ status: 500, description: arrivals.problemResponses[500].description })
  @ApiResponse({ status: 503, description: arrivals.problemResponses[503].description })
  @ResponseSchema(arrivals.successResponses[200].schema)
  async arrivals(
    @CurrentPrincipal() principal: ResolvedPrincipal,
    @Query(new StandardSchemaPipe(arrivals.querySchema)) query: MyAuctionLedgerArrivalsQuery,
  ): Promise<MyAuctionLedgerArrivalsV1Response> {
    try {
      return toMyAuctionLedgerArrivalsResponse(await this.runner.run(this.listArrivals.execute({
        workspaceId: principal.workspace.workspaceId,
        month: query.month === undefined ? null : kstMonth(query.month),
        businessIds: ids(query.businessId),
        sinceBuildId: BigInt(query.sinceBuildId),
      })));
    } catch (error) {
      throw httpFailure(error);
    }
  }
}
