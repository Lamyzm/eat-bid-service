/**
 * @module 책임: 요청자 워크스페이스의 관심 지역(또는 운영자가 둘러보는 업체 하나가 넣은 지역)에서 앞으로 30일 안에 마감하는(사실상 열린)
 * 하한율 90·88 공고를 고르고, 공고마다 전국 공식·이번 달 맞춤 금액(두 장·한 장·예비)과 요청하면 아침 갱신·학습 맞춤 금액을 계산하는
 * 오늘 투찰 use case와 그 내부 record를 소유한다. 금액은 그 공고를 요청 워크스페이스의 시장 자리가 맡은 줄에만 싣는다(ADR 0071 결정 9).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { AuctionAmountAccess, CheckAuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import type { RegionPreferenceRepository } from "../../account/application/region-preference-repository";
import { positionBids, type BidPositionResult } from "../domain/bid-position-rule";
import { KST_TIME_ZONE, kstMonthOf } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { boardDisplayEntries, type BidDisplayLedger } from "./bid-display-ledger";
import {
  learnedPickFor,
  type DecideLearnedPick,
  type LearnedPickCellRecord,
  type LearnedPickDecision,
  type LearnedPickScope,
} from "./decide-learned-pick";
import {
  marketPickCellFor,
  marketPickWindowOf,
  type DecideMarketPick,
  type MarketPickCell,
  type MarketPickDecision,
} from "./decide-market-pick";
import {
  habitCompetitorCount,
  morningHabitPickFor,
  type DecideMorningHabitPick,
  type MorningHabitDecision,
  type MorningHabitPickResult,
} from "./decide-morning-habit-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { OperatorFirmMarketRecord, OperatorFirmReader } from "./operator-firm-reader";
import { firmMarketWindowOf, OperatorFirmNotFound } from "./operator-firms";

/** 열린 공고 목록 한 쪽의 상한과 같다. */
const BOARD_PAGE_SIZE = 200;
/**
 * 따라 읽을 쪽 수의 상한이다. 하한율은 목록을 읽은 뒤에 거르므로 다른 하한율 공고도 쪽을 차지한다. 성수기 이틀·넓은 관심 지역이
 * 겹쳐도 넉넉하게 잡고(1,000건), 그래도 남으면 잘렸다고 응답에 싣는다 — 늦게 마감하는 공고가 말없이 빠지면 안 된다.
 */
const BOARD_MAX_PAGES = 5;
/**
 * 마감 창의 길이(KST 날짜 수)다. 사장님은 오늘·내일만이 아니라 열린 공고를 다 보고 미리 준비한다(2026-10-14 사용자). eaT 공고는
 * 게시부터 마감까지 길어야 두세 주라 30일이면 열린 공고 전부이고, 목록 reader의 시간 창 상한(720시간)에도 든다.
 */
const BOARD_WINDOW_DAYS = 30;
/** 이 조각이 다루는 하한율이다. 88은 금액을 화면에 보이지 않지만 공고는 목록에 남긴다(PDR-0008). */
const BOARD_FLOOR_RATES: readonly string[] = ["90.000", "88.000"];

export interface MyBidBoardRowRecord {
  readonly auction: OpenAuctionRecord;
  /** 기초금액이 관측되지 않았으면 null이다. 행을 빼면 공고를 놓친다. */
  readonly rule: BidPositionResult | null;
  readonly market: MarketPickCell | null;
  /** 아침 갱신을 요청하지 않았거나 기초금액이 관측되지 않았으면 null이다. */
  readonly morningHabit: MorningHabitPickResult | null;
  /** 학습 맞춤을 요청하지 않았거나, 켜진 업체가 없거나, 하한율 90% 공고가 아니거나, 기초금액이 관측되지 않았으면 null이다. */
  readonly learnedPick: LearnedPickCellRecord | null;
  /**
   * 이 줄의 금액을 요청 워크스페이스가 받는지다. 기초금액이 없어 금액을 만들 수 없는 줄과 운영자 둘러보기는 배정을 묻지 않아 null이다.
   * `granted`가 아니면 위 금액 칸 넷이 모두 null이다.
   */
  readonly amountAccess: AuctionAmountAccess | null;
}

export type MyBidBoardRecord =
  | { readonly state: "unconfirmed"; readonly asOf: Temporal.Instant }
  | {
    readonly state: "confirmed";
    readonly asOf: Temporal.Instant;
    /** 이 KST 날짜 0시 전에 마감하는 공고만 담았다 — 오늘부터 `BOARD_WINDOW_DAYS`일, 사실상 열린 공고 전부다. */
    readonly closesBeforeDate: string;
    readonly decision: MarketPickDecision;
    /** 요청이 아침 갱신을 고르지 않았거나 둘러보기면 null이다. */
    readonly habit: MorningHabitDecision | null;
    /** 운영자가 업체 하나를 둘러볼 때 그 업체와 공고를 고른 지역이다. 기본 화면은 null이다. */
    readonly browse: OperatorFirmMarketRecord | null;
    /** 요청이 학습 맞춤을 고르지 않았으면 null이다. 골랐는데 켜진 업체가 없으면 `off` 결정이다. */
    readonly learned: LearnedPickDecision | null;
    /** 요청이 줄마다 배정 판정을 응답에 싣기를 골랐는가다. 판정 자체는 고르지 않아도 늘 한다. */
    readonly amountAccessRequested: boolean;
    readonly rows: readonly MyBidBoardRowRecord[];
    /** 쪽 상한에 닿아 늦게 마감하는 공고 일부를 읽지 못했다. */
    readonly truncated: boolean;
  };

export interface GetMyBidBoardInput {
  readonly principal: ResolvedPrincipal;
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
  readonly includeMorningHabit: boolean;
  readonly includeLearnedPick: boolean;
  readonly includeAmountAccess: boolean;
  /** 운영자가 둘러볼 업체다(#251). null이면 요청자 워크스페이스의 기본 화면이다. 운영자 인가는 controller가 한다. */
  readonly firm: bigint | null;
}

interface BoardListing {
  readonly auctions: readonly OpenAuctionRecord[];
  readonly closesBeforeDate: string;
  readonly truncated: boolean;
}

/**
 * 관심 지역은 query가 아니라 저장소에서 읽는다. 화면이 보낸 지역으로 남의 시장을 펼치지 않게 하는 것은 조합 건수 operation과
 * 같은 이유다(PDR-0001). 마감 창은 KST 달력이다 — UTC로 자르면 밤 9시 이후 요청이 하루 밀린다.
 */
export class GetMyBidBoard {
  constructor(
    private readonly reader: OpenAuctionReader,
    private readonly regions: RegionPreferenceRepository,
    private readonly decideMarketPick: DecideMarketPick,
    private readonly decideMorningHabit: DecideMorningHabitPick,
    private readonly clock: Clock,
    private readonly ledger: BidDisplayLedger,
    private readonly firms: OperatorFirmReader,
    private readonly decideLearnedPick: DecideLearnedPick,
    private readonly amountAccess: Pick<CheckAuctionAmountAccess, "forWorkspace">,
  ) {}

  execute(input: GetMyBidBoardInput): Effect.Effect<MyBidBoardRecord, ProcurementDependencyUnavailable | OperatorFirmNotFound> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OperatorFirmNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyBidBoardInput): Promise<MyBidBoardRecord> {
    // 요청당 한 번 읽는다. 창·열림 판정·맞춤 달이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    if (input.firm !== null) return await this.browse(input, input.firm, asOf);
    const preference = await this.regions.readPreference(input.principal.workspace.workspaceId);
    if (preference.confirmedAt === null) return { state: "unconfirmed", asOf };

    const listing = await this.listBoard(asOf, preference.areas.map((area) => area.codeValueId), input);
    // 배수는 공고와 무관해 한 번만 고른다. 하한율이 섞여 있어 하한율을 넘기지 않는다. 세 결정과 배정 판정은 서로 기다릴 이유가 없다.
    const workspaceId = input.principal.workspace.workspaceId;
    const [decision, habit, learned, access] = await Promise.all([
      this.decideMarketPick.decide({ workspaceId }),
      input.includeMorningHabit ? this.decideMorningHabit.decide({ workspaceId }) : Promise.resolve(null),
      this.learned(input, { kind: "workspace", workspaceId }, asOf, listing.auctions),
      // 순서가 권한 경계다(ADR 0071 결정 3): 배정을 먼저 기록하고, 맡은 줄에만 금액을 싣고, 그 응답을 장부에 남긴다. 판정은 실패를
      // 던지지 않고 `withheld`로 닫으므로 배정 장애가 공고 목록까지 503으로 만들지 않는다.
      this.amountAccess.forWorkspace({
        workspaceId,
        auctionAttemptIds: listing.auctions.filter((auction) => auction.baseAmount !== null).map((auction) => auction.auctionAttemptId),
      }),
    ]);
    const record: MyBidBoardRecord = {
      state: "confirmed",
      asOf,
      closesBeforeDate: listing.closesBeforeDate,
      decision,
      habit,
      browse: null,
      learned,
      amountAccessRequested: input.includeAmountAccess,
      rows: listing.auctions.map((auction) => gated(rowOf(auction, decision, habit, learned), access)),
      truncated: listing.truncated,
    };
    // 화면에 내보낸 금액을 장부에 남긴다(ADR 0068). 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다.
    await this.ledger.record({ workspaceId, servedAt: asOf, entries: boardDisplayEntries(record) });
    return record;
  }

  /**
   * 운영자 둘러보기(#251)다. 고른 업체 하나가 혼자 넣는다고 보고, 그 업체가 이번 달 맞춤 창의 하한 90 공고에 넣은 eaT 참가제한지역
   * 코드로 공고를 고르며, 맞춤은 같은 결정에 업체 하나를 넣어 한 장을 고른다. 아침 갱신은 첫 판에서 뺀다.
   *
   * 결정(ADR 0071 보완): 둘러보기 응답은 화면 장부(ADR 0068)와 공고 배정(ADR 0071)을 쓰지 않는다. 결정 3은 운영자가 업체 눈으로
   * 보는 경로가 배정을 쓰지 않는다고 했고, 결정 9는 운영자도 추천 금액을 자기 자리로만 받는다고 했다. 둘러보기는 넣을 값의 출처가
   * 아니라 운영자가 점검하는 화면이다 — 장부에 적으면 요청자 워크스페이스가 받지 않은 다른 업체의 값이 그 워크스페이스가 받은 값처럼
   * 남아 복기와 성적이 섞인다. 같은 이유로 등록 사업장(`app.registered_business`)도 읽지도 바꾸지도 않는다.
   */
  private async browse(input: GetMyBidBoardInput, supplierPartyId: bigint, asOf: Temporal.Instant): Promise<MyBidBoardRecord> {
    const month = kstMonthOf(asOf);
    const firm = await this.firms.read(supplierPartyId, firmMarketWindowOf(marketPickWindowOf(month)));
    if (firm === null) throw new OperatorFirmNotFound(supplierPartyId);
    const areas = firm.market.areas.map((entry) => entry.area.codeValueId);
    const [listing, decision] = await Promise.all([
      // 넣은 지역이 없으면 목록을 읽지 않는다. 빈 지역 목록은 목록 reader에서 "지역 미관측 공고만"이 되어 그 업체와 무관한 공고가 남는다.
      areas.length === 0 ? Promise.resolve(emptyListing(asOf)) : this.listBoard(asOf, areas, input),
      // 지역을 고른 창과 같은 달로 고른다. 따로 시계를 읽으면 달이 바뀌는 순간 값과 공고가 다른 창을 본다.
      this.decideMarketPick.decide({ supplierPartyId, month }),
    ]);
    // 학습 맞춤도 스위치 대신 고른 업체 하나로 같은 값 읽기를 쓴다. 장부를 쓰지 않는 것은 위와 같은 이유다.
    const learned = await this.learned(input, { kind: "firm", supplierPartyId }, asOf, listing.auctions);
    return {
      state: "confirmed",
      asOf,
      closesBeforeDate: listing.closesBeforeDate,
      decision,
      habit: null,
      browse: firm,
      learned,
      amountAccessRequested: false,
      rows: listing.auctions.map((auction) => rowOf(auction, decision, null, learned)),
      truncated: listing.truncated,
    };
  }

  /** 학습 맞춤은 값을 낼 수 있는 공고(하한율 90%, 기초금액 관측)만 묻는다. 목록과 같은 기준 시각의 달로 물러설 맞춤을 고른다. */
  private async learned(
    input: GetMyBidBoardInput,
    scope: LearnedPickScope,
    asOf: Temporal.Instant,
    auctions: readonly OpenAuctionRecord[],
  ): Promise<LearnedPickDecision | null> {
    if (!input.includeLearnedPick) return null;
    const auctionAttemptIds = auctions
      .filter((auction) => auction.floorRate === LEARNED_PICK_FLOOR_RATE && auction.baseAmount !== null)
      .map((auction) => auction.auctionAttemptId);
    return await this.decideLearnedPick.decide({ scope, month: kstMonthOf(asOf), auctionAttemptIds });
  }

  private async listBoard(
    asOf: Temporal.Instant,
    eligibilityAreaCodeValueIds: readonly bigint[],
    input: GetMyBidBoardInput,
  ): Promise<BoardListing> {
    const { closesBeforeDate, closesBefore } = boardWindow(asOf);
    // 목록 reader는 시간 창만 받는다. 올림한 만큼 넘친 행은 아래에서 날짜 경계로 다시 자른다.
    const hours = Math.min(720, Math.max(1, Math.ceil(asOf.until(closesBefore).total({ unit: "hours" }))));

    const query = {
      asOf,
      sidoCodeValueId: null,
      sigunguCodeValueIds: null,
      includeUnknownRegion: false,
      eligibilityAreaCodeValueIds,
      itemAtoms: input.itemAtoms,
      includeUnknownItem: input.includeUnknownItem,
      searchText: null,
      onlyWithoutBids: false,
      closesWithinHours: hours,
      closesOnKst: null,
      announcedOnKst: null,
      baseAmountMin: null,
      baseAmountMax: null,
      limit: BOARD_PAGE_SIZE,
    };
    const listed: OpenAuctionRecord[] = [];
    let cursor: bigint | null = null;
    let truncated = false;
    for (let page = 1; ; page += 1) {
      const listing = await this.reader.listOpen({ ...query, cursor });
      if (listing.kind !== "page") {
        // 첫 쪽은 cursor 없이 읽으므로 사라진 cursor가 일어날 수 없다. 일어나면 계약 위반이라 장애로 닫는다.
        if (cursor === null) throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
        // 다음 쪽을 읽는 사이 목록이 바뀌었다. 읽은 데까지 내고 잘렸다고 말한다.
        truncated = true;
        break;
      }
      listed.push(...listing.page.auctions);
      cursor = listing.page.nextCursor;
      if (cursor === null) break;
      if (page >= BOARD_MAX_PAGES) {
        truncated = true;
        break;
      }
    }

    const auctions = listed.filter((auction) =>
      auction.closesAt !== null
      && Temporal.Instant.compare(auction.closesAt, closesBefore) < 0
      // 하한율 미관측 공고는 남긴다. 하한율은 상세 수집에서만 오므로 그 수집이 밀린 날 행을 빼면 공고가 흔적 없이 사라진다.
      && (auction.floorRate === null || BOARD_FLOOR_RATES.includes(auction.floorRate)));
    return { auctions, closesBeforeDate, truncated };
  }
}

/** 오늘부터 `BOARD_WINDOW_DAYS`일의 KST 달력 창이다. UTC로 자르면 밤 9시 이후 요청이 하루 밀린다. */
function boardWindow(asOf: Temporal.Instant): { readonly closesBeforeDate: string; readonly closesBefore: Temporal.Instant } {
  const closesBeforeDate = asOf.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().add({ days: BOARD_WINDOW_DAYS });
  return {
    closesBeforeDate: closesBeforeDate.toString(),
    closesBefore: closesBeforeDate.toZonedDateTime(KST_TIME_ZONE).toInstant(),
  };
}

function emptyListing(asOf: Temporal.Instant): BoardListing {
  return { auctions: [], closesBeforeDate: boardWindow(asOf).closesBeforeDate, truncated: false };
}

/**
 * 맡지 않은 줄의 금액 칸을 모두 비운다. 판정이 없는 줄(기초금액 미관측)은 이미 금액이 없다. 판정 map에 빠진 줄은 받는다고 보지 않는다
 * — 빠진 까닭을 모르는 채로 금액을 내면 fail-closed가 깨진다.
 */
function gated(row: MyBidBoardRowRecord, access: ReadonlyMap<bigint, AuctionAmountAccess>): MyBidBoardRowRecord {
  if (row.auction.baseAmount === null) return row;
  const amountAccess: AuctionAmountAccess = access.get(row.auction.auctionAttemptId) ?? { kind: "withheld", reason: "unavailable" };
  if (amountAccess.kind === "granted") return { ...row, amountAccess };
  return { ...row, rule: null, market: null, morningHabit: null, learnedPick: null, amountAccess };
}

function rowOf(
  auction: OpenAuctionRecord,
  decision: MarketPickDecision,
  habit: MorningHabitDecision | null,
  learned: LearnedPickDecision | null,
): MyBidBoardRowRecord {
  const { baseAmount, floorRate } = auction;
  if (baseAmount === null) return { auction, rule: null, market: null, morningHabit: null, learnedPick: null, amountAccess: null };
  const participation = auction.bidCount === null ? null : { bidCount: auction.bidCount, observedAt: auction.observedAt };
  const rule = positionBids({ baseAmount, floorRate, participation, deadlineAt: auction.closesAt });
  const market = marketPickCellFor(decision, { baseAmount, floorRate });
  const morningHabit = habit === null ? null : morningHabitPickFor(habit, {
    baseAmount,
    floorRate,
    deadlineAt: auction.closesAt,
    competitorCount: habitCompetitorCount({ floorRate, deadlineAt: auction.closesAt, participation }),
  });
  const learnedPick = learned === null ? null : learnedPickFor(learned, { auctionAttemptId: auction.auctionAttemptId, baseAmount, floorRate });
  return { auction, rule, market, morningHabit, learnedPick, amountAccess: null };
}
