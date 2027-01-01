/** @module 책임: 공고 조회와 열린 공고 목록 HTTP 계약을 application Effect와 상태별 응답으로 연결한다. */
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import { ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  auctionV1Operations,
  type AuctionV1Response,
  MAX_CALENDAR_WINDOW_DAYS,
  type OpenAuctionListV1Response,
  type OpenAuctionSummaryV1Response,
} from "@eatbid/contracts";
import type { z } from "zod";
import { Temporal } from "@eatbid/domain";
import type { AuthenticatedSubject } from "../../../../platform/auth/auth-identity";
import { AUTH_TOKENS } from "../../../../platform/auth/auth.tokens";
import { ProviderSubject } from "../../../../platform/auth/principal.decorator";
import type { PrincipalReader } from "../../../../platform/auth/principal-reader";
import { ProviderSessionGuard } from "../../../../platform/auth/session.guard";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ResponseSchema } from "../../../../platform/http/response-schema.interceptor";
import { StandardSchemaPipe } from "../../../../platform/http/standard-schema.pipe";
import { FindSeatAreaScope } from "../../../entitlement/shared/notice-seats/application/find-seat-area-scope";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import {
  AuctionDependencyUnavailable,
  AuctionNotFound,
  FindAuction,
} from "../../application/find-auction";
import { ListOpenAuctions, OpenAuctionCursorInvalid } from "../../application/list-open-auctions";
import { FindAuctionItemReading } from "../../open-auctions/application/find-auction-item-reading";
import { FindAuctionRebid } from "../../open-auctions/application/find-auction-rebid";
import type { OpenAuctionNarrowing } from "../../application/open-auction-reader";
import { SummarizeOpenAuctions } from "../../application/summarize-open-auctions";
import { auctionId } from "../../domain/auction-id";
import { toAuctionResponse } from "./auction.presenter";
import { toOpenAuctionListResponse } from "./open-auction.presenter";
import { toOpenAuctionSummaryResponse } from "./open-auction-summary.presenter";

const listOperation = auctionV1Operations.listOpen;
const summaryOperation = auctionV1Operations.summarizeOpen;

type OpenAuctionQuery = z.output<typeof listOperation.querySchema>;
type OpenAuctionSummaryQueryInput = z.output<typeof summaryOperation.querySchema>;

/**
 * 목록·요약의 opt-in 거름(넣을 공고 펼침판 #1246, 읽어 낸 품목 ADR 0138)을 use case 입력으로 옮긴다. 목록과 요약이 같은 규칙으로 옮겨야 칩의 수와 목록 수가 같다. 건 거름만
 * 싣는다 — 안 건 요청의 use case 입력은 옛 꼴 그대로다.
 */
function narrowingInput(
  query: Pick<OpenAuctionQuery, "floorRate" | "changeKind" | "closesHour" | "eligibilityUnknown" | "qMatch"> & { readonly include?: readonly string[] },
): OpenAuctionNarrowing {
  return {
    ...(query.floorRate === undefined ? {} : { floorRateFilter: query.floorRate }),
    ...(query.changeKind === undefined ? {} : { changeKindFilter: query.changeKind }),
    ...(query.closesHour === undefined ? {} : { closesHourKst: query.closesHour }),
    ...(query.eligibilityUnknown === undefined ? {} : { excludeUnknownEligibility: true }),
    ...(query.qMatch === undefined ? {} : { searchWords: true }),
    ...(query.include?.includes("item-reading") === true ? { withItemReadings: true } : {}),
  };
}

/**
 * 달력 창의 길이다. 양끝을 포함하므로 같은 날이면 1이다.
 *
 * `Date`로 밀리초를 빼지 않는다. 달력일 뺄셈은 시간대가 없는 계산인데 `Date`를 거치면 순간이 되어
 * 경계마다 시간대를 다시 정해야 하고, 그 순간 값의 의미가 타입에서 사라진다(AGENTS 15).
 */
function calendarWindowDays(query: OpenAuctionSummaryQueryInput): number {
  const from = Temporal.PlainDate.from(query.calendarFrom);
  const to = Temporal.PlainDate.from(query.calendarTo);
  return from.until(to, { largestUnit: "day" }).days + 1;
}

/**
 * 공고 판단 재료는 로그인해야 열린다. class에 붙이는 이유는 이 controller에 새 handler가 붙을 때
 * decorator를 빠뜨리면 그 하나만 조용히 공개되기 때문이다. 요구 수준은 `provider_session`이라 app
 * 계정 초기화 여부는 보지 않는다(ADR 0032 §5·§12).
 */
@UseGuards(ProviderSessionGuard)
@Controller({
  path: auctionV1Operations.find.controllerPath,
  version: auctionV1Operations.find.version ?? VERSION_NEUTRAL,
})
export class AuctionController {
  constructor(
    private readonly findAuction: FindAuction,
    private readonly listOpenAuctions: ListOpenAuctions,
    private readonly summarizeOpenAuctions: SummarizeOpenAuctions,
    private readonly effectRunner: EffectRunner,
    private readonly findAuctionRebid: FindAuctionRebid,
    private readonly findAuctionItemReading: FindAuctionItemReading,
    @Inject(AUTH_TOKENS.principalReader) private readonly principals: PrincipalReader,
    private readonly seatAreas: FindSeatAreaScope,
  ) {}

  /**
   * `eligibilityScope=mine`일 때만 로그인한 사람의 계정을 풀어 자리 지역을 읽는다(ADR 0155 결정 8). 이 controller는 계정 초기화 전에도 열리는 공고 사실이라
   * guard를 올리지 않는다. 초기화 전 계정과 자리가 없는 계정은 좁히지 않는다. 읽지 못하면 전국 목록으로 메우지 않고 503이다.
   */
  private async seatNarrowing(
    subject: AuthenticatedSubject, scope: OpenAuctionQuery["eligibilityScope"],
  ): Promise<Pick<OpenAuctionNarrowing, "seatAreaCodeValueIds">> {
    if (scope === undefined) return {};
    try {
      const principal = await this.principals.findBySubject(subject.subject);
      const ids = principal === null ? null : await this.seatAreas.forWorkspace(principal.workspace.workspaceId);
      return ids === null ? {} : { seatAreaCodeValueIds: ids };
    } catch (error) {
      throw new ProcurementDependencyUnavailable(error);
    }
  }

  // 목록 핸들러를 `:auctionId`보다 먼저 둔다. 패턴이 달라 충돌하지 않지만 읽는 순서를 경로 구체성 순으로 맞춘다.
  @Get(listOperation.handlerPath)
  @ApiOperation({ operationId: listOperation.operationId, summary: listOperation.summary })
  @ApiResponse({ status: 200, description: listOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: listOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: listOperation.problemResponses[401].description })
  @ApiResponse({ status: 503, description: listOperation.problemResponses[503].description })
  @ResponseSchema(listOperation.successResponses[200].schema)
  async listOpen(
    @Query(new StandardSchemaPipe(listOperation.querySchema)) query: OpenAuctionQuery,
    @ProviderSubject() subject: AuthenticatedSubject,
  ): Promise<OpenAuctionListV1Response> {
    let sidoCodeValueId: bigint | null;
    let sigunguCodeValueIds: readonly bigint[] | null;
    let eligibilityAreaCodeValueIds: readonly bigint[] | null;
    let cursor: bigint | null;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      sidoCodeValueId = query.sido === undefined ? null : BigInt(query.sido);
      sigunguCodeValueIds = query.sigungu === undefined
        ? null
        : query.sigungu.map((value) => BigInt(value));
      // 필터 없음(`null`)과 고른 지역이 없음(빈 배열)은 다른 요청이다. query에 key가 없으면 앞이다.
      eligibilityAreaCodeValueIds = query.eligibilityArea === undefined
        ? null
        : query.eligibilityArea.map((value) => BigInt(value));
      cursor = query.cursor === undefined ? null : BigInt(query.cursor);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    // 계약이 타입으로 못 막는 조합 둘을 여기서 닫는다. 시군구만 온 요청은 어느 시도 안인지 말하지 않고,
    // 달력일과 시간 창을 함께 보낸 요청은 두 축이 서로 다른 창을 뜻해 무엇을 물은 것인지 알 수 없다.
    if (sigunguCodeValueIds !== null && sidoCodeValueId === null) {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    if (query.closesOn !== undefined && query.closesWithinHours !== undefined) {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      // use case는 내부 record를 돌려주고 wire 직렬화는 presenter가 한다(ADR 0045 결정 1).
      return toOpenAuctionListResponse(await this.effectRunner.run(this.listOpenAuctions.execute({
        sidoCodeValueId,
        sigunguCodeValueIds,
        includeUnknownRegion: query.regionUnknown !== undefined,
        eligibilityAreaCodeValueIds,
        itemAtoms: query.items ?? null,
        includeUnknownItem: query.itemUnknown !== undefined,
        searchText: query.q ?? null,
        onlyWithoutBids: query.bidState !== undefined,
        closesWithinHours: query.closesWithinHours ?? null,
        closesOnKst: query.closesOn ?? null,
        announcedOnKst: query.announcedOn ?? null,
        baseAmountMin: query.baseAmountMin ?? null,
        baseAmountMax: query.baseAmountMax ?? null,
        cursor,
        limit: query.limit,
        // 계약이 양의 bigint 문자열을 강제했다(학교 상세의 지금 열린 공고, #933). 건 요청에만 싣는다 — 안 건 요청의 use case 입력은 그대로다.
        ...(query.organization === undefined ? {} : { organizationId: BigInt(query.organization) }),
        // 넣을 공고 펼침판 거름과 칸(#1246)도 건 요청에만 싣는다. 짝 규칙(시는 날짜와, 낱말 찾기는 검색어와)은 계약이 검사했다.
        ...narrowingInput(query),
        ...await this.seatNarrowing(subject, query.eligibilityScope),
        ...(query.include?.includes("opens-at") === true ? { includeOpensAt: true } : {}),
        ...(query.include?.includes("external-bid-id") === true ? { includeExternalBidId: true } : {}),
      })));
    } catch (error) {
      // use case의 예상 실패만 공개 taxonomy로 번역하고, 알 수 없는 결함은 전역 필터에 맡긴다.
      if (error instanceof OpenAuctionCursorInvalid) {
        throw new BadRequestException({ code: "VALIDATION_ERROR" });
      }
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }

  /**
   * `auctions/summary`는 **`auctions/:auctionId`보다 앞에** 있어야 한다. 뒤에 두면 고정 segment가 path
   * parameter에 먹혀 요약 요청이 "summary라는 id의 공고"를 찾는 요청이 되고, id 형식 검증에서 400이
   * 난다. 계약 registry의 순서와 이 순서가 같아야 한다.
   */
  @Get(summaryOperation.handlerPath)
  @ApiOperation({ operationId: summaryOperation.operationId, summary: summaryOperation.summary })
  @ApiResponse({ status: 200, description: summaryOperation.successResponses[200].description })
  @ApiResponse({ status: 400, description: summaryOperation.problemResponses[400].description })
  @ApiResponse({ status: 401, description: summaryOperation.problemResponses[401].description })
  @ApiResponse({ status: 503, description: summaryOperation.problemResponses[503].description })
  @ResponseSchema(summaryOperation.successResponses[200].schema)
  async summarizeOpen(
    @Query(new StandardSchemaPipe(summaryOperation.querySchema)) query: OpenAuctionSummaryQueryInput,
    @ProviderSubject() subject: AuthenticatedSubject,
  ): Promise<OpenAuctionSummaryV1Response> {
    let sidoCodeValueId: bigint | null;
    let sigunguCodeValueIds: readonly bigint[] | null;
    let eligibilityAreaCodeValueIds: readonly bigint[] | null;
    try {
      sidoCodeValueId = query.sido === undefined ? null : BigInt(query.sido);
      sigunguCodeValueIds = query.sigungu === undefined ? null : query.sigungu.map((value) => BigInt(value));
      eligibilityAreaCodeValueIds = query.eligibilityArea === undefined
        ? null
        : query.eligibilityArea.map((value) => BigInt(value));
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    if (sigunguCodeValueIds !== null && sidoCodeValueId === null) {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    // 창의 양끝 순서와 길이는 계약이 문자열 형식만 보므로 여기서 닫는다. 뒤집힌 창은 빈 달력을 내는
    // 대신 거절해야 화면이 "그날은 없다"와 "잘못 물었다"를 구분한다.
    if (query.calendarTo < query.calendarFrom || calendarWindowDays(query) > MAX_CALENDAR_WINDOW_DAYS) {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      return toOpenAuctionSummaryResponse(await this.effectRunner.run(this.summarizeOpenAuctions.execute({
        sidoCodeValueId,
        sigunguCodeValueIds,
        includeUnknownRegion: query.regionUnknown !== undefined,
        eligibilityAreaCodeValueIds,
        itemAtoms: query.items ?? null,
        includeUnknownItem: query.itemUnknown !== undefined,
        searchText: query.q ?? null,
        baseAmountMin: query.baseAmountMin ?? null,
        baseAmountMax: query.baseAmountMax ?? null,
        calendarFrom: query.calendarFrom,
        calendarTo: query.calendarTo,
        ...narrowingInput(query),
        ...await this.seatNarrowing(subject, query.eligibilityScope),
        ...(query.closesOn === undefined ? {} : { closesOnKst: query.closesOn }),
        ...(query.announcedOn === undefined ? {} : { announcedOnKst: query.announcedOn }),
        ...(query.include?.includes("facets") === true
          ? {
            facets: {
              day: query.facetDay ?? null,
              areaCodeValueIds: query.facetAreas?.map((value) => BigInt(value)) ?? null,
              areaWithSido: query.include.includes("area-with-sido"),
            },
          }
          : {}),
      })));
    } catch (error) {
      if (error instanceof ProcurementDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }

  @Get(auctionV1Operations.find.handlerPath)
  @ApiOperation({
    operationId: auctionV1Operations.find.operationId,
    summary: auctionV1Operations.find.summary,
  })
  @ApiResponse({ status: 200, description: auctionV1Operations.find.successResponses[200].description })
  @ApiResponse({ status: 400, description: auctionV1Operations.find.problemResponses[400].description })
  @ApiResponse({ status: 401, description: auctionV1Operations.find.problemResponses[401].description })
  @ApiResponse({ status: 404, description: auctionV1Operations.find.problemResponses[404].description })
  @ApiResponse({ status: 503, description: auctionV1Operations.find.problemResponses[503].description })
  @ResponseSchema(auctionV1Operations.find.successResponses[200].schema)
  async find(
    @Param("auctionId", new StandardSchemaPipe(auctionV1Operations.find.pathSchema.shape.auctionId)) rawId: string,
    @Query(new StandardSchemaPipe(auctionV1Operations.find.querySchema)) query: z.output<typeof auctionV1Operations.find.querySchema>,
  ): Promise<AuctionV1Response> {
    let id: bigint;
    try {
      // 계약 검증 뒤에도 변환 자체는 예외를 낼 수 있으므로 transport 400 경계 안에서 닫는다.
      id = BigInt(rawId);
    } catch {
      throw new BadRequestException({ code: "VALIDATION_ERROR" });
    }
    try {
      const record = await this.effectRunner.run(this.findAuction.execute({ auctionId: auctionId(id) }));
      // 재공고와 읽어 낸 품목은 물었을 때만 읽는다. 공고가 없으면 위에서 404로 끝나 둘 다 묻지 않는다.
      const wanted = query?.include ?? [];
      const rebid = wanted.includes("rebid") ? await this.effectRunner.run(this.findAuctionRebid.execute(auctionId(id))) : undefined;
      const itemReading = wanted.includes("item-reading")
        ? await this.effectRunner.run(this.findAuctionItemReading.execute(auctionId(id)))
        : undefined;
      return toAuctionResponse(record, { rebid, itemReading });
    } catch (error) {
      // use case의 예상 실패만 공개 taxonomy로 번역하고, 알 수 없는 결함은 전역 필터에 맡긴다.
      if (error instanceof AuctionNotFound) {
        throw new NotFoundException({ code: "AUCTION_NOT_FOUND" });
      }
      if (error instanceof AuctionDependencyUnavailable) {
        throw new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" });
      }
      throw error;
    }
  }
}
