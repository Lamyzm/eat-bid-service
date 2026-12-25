/**
 * @module 책임: 요청자 워크스페이스의 관심 지역이나 등록 사업장의 지역(또는 운영자가 둘러보는 업체 하나가 넣은 지역)에서 앞으로 30일 안에 마감하는(사실상 열린)
 * 하한율 90·88 공고를 고르고, 공고마다 전국 공식·이번 달 맞춤 금액(두 장·한 장·예비)과 요청하면 아침 갱신·학습 맞춤 금액을 계산하는
 * 오늘 투찰 use case와 그 내부 record를 소유한다. 금액은 그 공고를 요청 워크스페이스의 시장 자리가 맡은 줄에만 싣는다(ADR 0071 결정 9).
 * 요청하면 사업장마다(둘러보기면 그 업체 하나에, #963) 값 칸 하나를 확장과 같은 판정(`DecideAccountValues`)으로 싣는다(#533). 조건(사업장·참가제한지역·품목·찾기·마감 칩)·사업장
 * 소유 확인·바뀐 줄 다시 읽기·쪽 나눔을 같은 읽기에서 받는다(#919) — 값 칸이 화면 장부를 거치는 길은 이 읽기 하나다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { AuctionAmountAccess, CheckAuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import type { RegionPreferenceRepository } from "../../account/application/region-preference-repository";
import { positionBids, type BidPositionResult } from "../domain/bid-position-rule";
import { KST_TIME_ZONE, kstMonthOf } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { boardDisplayEntries, type BidDisplayEntry, type BidDisplayLedger } from "./bid-display-ledger";
import type { BidBoardBusinessCellRecord, BidBoardCellRecord } from "./bid-board-cells";
import { businessCellRows, firmCellRows } from "./bid-board-cell-rows";
import type { BidBoardItemHistoryReader } from "./bid-board-item-history-reader";
import { BidBoardBusinessNotOwned, resolveBidBoardScope, type BidBoardConditions } from "./bid-board-scope";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "./business-area-reader";
import { businessValueLedgerEntries, type AccountValueRecord } from "./decide-business-value";
import {
  learnedPickFor,
  type DecideLearnedPick,
  type LearnedPickCellRecord,
  type LearnedPickDecision,
  type WorkspaceLearnedPick,
} from "./decide-learned-pick";
import { businessValueModelsFor, type BusinessValueModelsRecord } from "./value-models-cell";
import {
  marketPickCellFor,
  marketPickWindowOf,
  type DecideMarketPick,
  type MarketPickCell,
  type MarketPickDecision,
  withheldMarketPick,
} from "./decide-market-pick";
import {
  habitCompetitorCount,
  morningHabitPickFor,
  type DecideMorningHabitPick,
  type MorningHabitDecision,
  type MorningHabitPickResult,
} from "./decide-morning-habit-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import { BidBoardCursorNotFound, emptyListing, listOpenBoard, type BoardListing } from "./open-board-listing";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { OperatorFirmMarketRecord, OperatorFirmReader } from "./operator-firm-reader";
import { firmMarketWindowOf, OperatorFirmNotFound } from "./operator-firms";
import type { DecideAccountValues } from "../shared/value-split/application/decide-account-values";

/**
 * 사업장 지역을 정할 지난 투찰을 거슬러 세는 달 수다. 방학(1~2월)과 성수기를 한 번씩 넘어야 그 사업장이 실제로 넣는 지역이 다 드러난다.
 * 자리 신청 화면이 품목을 미리 고를 때 보는 지난 투찰도 12달이다(#222).
 */
const BUSINESS_AREA_LOOKBACK_MONTHS = 12;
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
  /**
   * 사업장마다 서버가 고른 값 칸이다(#533). 요청하지 않았거나 둘러보기면 null이다. 위 금액 칸과 달리 배정이 막힌 줄도 칸이 있다 —
   * 막힌 까닭(이용권 없음)을 칸이 말한다.
   */
  readonly businessValues: readonly BusinessValueCellRecord[] | null;
  /** 사업장마다 넣을 공고 값 칸이다(`include=business-cells`). 요청하지 않았거나 둘러보기면 null이다. */
  readonly businessCells: readonly BidBoardBusinessCellRecord[] | null;
  /** 둘러보는 업체 하나의 값 칸이다(`include=firm-cell`, #963). 고객 사업장 칸과 같은 판정이다. 둘러보기가 아니거나 요청하지 않았으면 null이다. */
  readonly firmCell: BidBoardCellRecord | null;
  /**
   * 사업장마다 이번 달 선정과 모델별 이 공고 값·최근 6개월 성적이다(`include=value-models`, ADR 0124). 요청하지 않았으면 없다. 금액을 받지
   * 않는 줄(배정 막힘)은 모델 값이 모두 null이고 선정·성적만 있다.
   */
  readonly valueModels?: readonly BusinessValueModelsRecord[];
}

export interface BusinessValueCellRecord {
  readonly registeredBusinessId: bigint;
  readonly value: AccountValueRecord;
}

export type MyBidBoardRecord =
  | { readonly state: "unconfirmed"; readonly asOf: Temporal.Instant }
  | {
    readonly state: "confirmed";
    readonly asOf: Temporal.Instant;
    /** 이 KST 날짜 0시 전에 마감하는 공고만 담았다 — 오늘부터 30일, 사실상 열린 공고 전부다. */
    readonly closesBeforeDate: string;
    readonly decision: MarketPickDecision;
    /** 요청이 아침 갱신을 고르지 않았거나 둘러보기면 null이다. */
    readonly habit: MorningHabitDecision | null;
    /** 운영자가 업체 하나를 둘러볼 때 그 업체와 공고를 고른 지역이다. 기본 화면은 null이다. */
    readonly browse: OperatorFirmMarketRecord | null;
    /** 사업장 지역으로 공고를 골랐을 때 사업장마다의 지역과 출처다. 관심 지역으로 골랐거나 둘러보기면 null이다. */
    readonly businessAreas: readonly BusinessAreaRecord[] | null;
    /** 요청이 학습 맞춤을 고르지 않았으면 null이다. 골랐는데 켜진 업체가 없으면 `off` 결정이다. */
    readonly learned: LearnedPickDecision | null;
    /** 요청이 줄마다 배정 판정을 응답에 싣기를 골랐는가다. 판정 자체는 고르지 않아도 늘 한다. */
    readonly amountAccessRequested: boolean;
    readonly rows: readonly MyBidBoardRowRecord[];
    /** 쪽 상한에 닿아 늦게 마감하는 공고 일부를 읽지 못했다. */
    readonly truncated: boolean;
    /** 쪽 나눔을 요청했을 때만 있다. `valueLedgerAt`은 장부에 남긴 기준 시각(= `asOf`)이다. */
    readonly page: {
      readonly nextCursor: bigint | null;
      readonly openAuctionBuildId: bigint | null;
      readonly valueLedgerAt: Temporal.Instant;
    } | null;
  };

export interface GetMyBidBoardInput {
  readonly principal: ResolvedPrincipal;
  readonly includeMorningHabit: boolean;
  readonly includeLearnedPick: boolean;
  readonly includeAmountAccess: boolean;
  /** 사업장마다 서버가 고른 값 칸을 줄에 싣는다(#533). 넣을 공고 화면과 확장이 같은 판정을 그린다. */
  readonly includeBusinessValues: boolean;
  /** 운영자가 둘러볼 업체다(#251). null이면 요청자 워크스페이스의 기본 화면이다. 운영자 인가는 controller가 한다. */
  readonly firm: bigint | null;
  /**
   * 목록 지역을 무엇으로 정하는지다. `business`는 등록 사업장마다 지난 투찰의 참가제한지역, 없으면 운영자가 정한 지역이다(#419).
   * `preference`는 옛 web을 위한 관심 지역이고, web이 옮기면 지운다. 둘러보기(`firm`)는 이 값을 보지 않는다.
   */
  readonly areaBasis: "preference" | "business";
  /**
   * 조건이다. 사업장·참가제한지역 조건은 사업장 지역 기준(`areaBasis=business`)에서만 온다 — 다른 기준과 함께 오는 요청은 controller가 400으로
   * 막는다. 둘러보기는 품목·찾기·마감 칩만 본다.
   */
  readonly conditions: BidBoardConditions;
  /** 바뀐 줄 다시 읽기의 공고 id다. null이면 조건 안 전부다. */
  readonly rereadIds: readonly bigint[] | null;
  /** 쪽 나눔이다. null이면 쪽 상한까지 따라 읽는다. */
  readonly page: { readonly cursor: bigint | null } | null;
  /** 사업장마다 넣을 공고 값 칸을 싣는다(`include=business-cells`). 사업장 지역 기준에서만 온다. */
  readonly includeBusinessCells: boolean;
  /** 둘러보는 업체의 값 칸을 싣는다(`include=firm-cell`, #963). 둘러보기(`firm`)에서만 온다. */
  readonly includeFirmCell: boolean;
  /** 사업장마다 이번 달 선정과 모델별 값·성적을 싣는다(`include=value-models`, ADR 0124). */
  readonly includeValueModels?: boolean;
}

type BoardAreas =
  | { readonly kind: "unconfirmed" }
  | {
    readonly kind: "areas";
    readonly codeValueIds: readonly bigint[];
    /** 응답에 싣는 사업장 지역이다. 고른 사업장과 무관하게 계정 사업장 전부다. */
    readonly businessAreas: readonly BusinessAreaRecord[] | null;
    /** 값 칸을 받을 사업장이다(`businessId`로 고른 것, 고르지 않았으면 null). */
    readonly selectedBusinessIds: readonly bigint[] | null;
  };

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
    private readonly businessAreas: BusinessAreaReader,
    private readonly itemHistory: BidBoardItemHistoryReader,
    private readonly accountValues: DecideAccountValues,
  ) {}

  execute(input: GetMyBidBoardInput): Effect.Effect<
    MyBidBoardRecord,
    ProcurementDependencyUnavailable | OperatorFirmNotFound | BidBoardBusinessNotOwned | BidBoardCursorNotFound
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) =>
        cause instanceof OperatorFirmNotFound || cause instanceof BidBoardBusinessNotOwned || cause instanceof BidBoardCursorNotFound
          ? cause
          : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyBidBoardInput): Promise<MyBidBoardRecord> {
    // 요청당 한 번 읽는다. 창·열림 판정·맞춤 달이 같은 기준 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    if (input.firm !== null) return await this.browse(input, input.firm, asOf);
    const areas = await this.boardAreas(input, asOf);
    if (areas.kind === "unconfirmed") return { state: "unconfirmed", asOf };

    // 사업장 지역이 하나도 없으면 목록을 읽지 않는다. 빈 지역 목록은 목록 reader에서 "지역 미관측 공고만"이 되어 사업장과 무관한
    // 공고가 남는다. 관심 지역 갈래는 옛 동작을 그대로 둔다.
    const listing = areas.businessAreas !== null && areas.codeValueIds.length === 0
      ? emptyListing(asOf)
      : await listOpenBoard(this.reader, asOf, areas.codeValueIds, boardFilter(input));
    // 배수는 공고와 무관해 한 번만 고른다. 하한율이 섞여 있어 하한율을 넘기지 않는다. 세 결정과 배정 판정은 서로 기다릴 이유가 없다.
    const workspaceId = input.principal.workspace.workspaceId;
    const wantsModels = input.includeValueModels === true;
    const wantsLearned = input.includeLearnedPick || input.includeBusinessValues || input.includeBusinessCells || wantsModels;
    // 공고 전체로 값을 나누는 서버는 사업장이 하나인 계정에도 받기 전 값을 감춘다. 업체 묶음의 맞춤과 아침 갱신이 그 계정에서는 곧 사업장의 값이다(ADR 0147).
    const { hidesAccountPick } = this.accountValues;
    const [decision, habit, valued, access] = await Promise.all([
      hidesAccountPick ? withheldMarketPick(kstMonthOf(asOf)) : this.decideMarketPick.decide({ workspaceId }),
      input.includeMorningHabit && !hidesAccountPick ? this.decideMorningHabit.decide({ workspaceId }) : Promise.resolve(null),
      // 학습 칸과 사업장 값 칸은 같은 결정을 쓴다. 따로 부르면 두 칸이 다른 스냅샷의 등록 목록을 볼 수 있다.
      wantsLearned
        ? this.decideLearnedPick.decideForWorkspace({
          workspaceId, month: kstMonthOf(asOf), auctionAttemptIds: learnedTargets(listing.auctions), withModels: wantsModels,
        })
        : Promise.resolve(null),
      // 순서가 권한 경계다(ADR 0071 결정 3): 배정을 먼저 기록하고, 맡은 줄에만 금액을 싣고, 그 응답을 장부에 남긴다. 판정은 실패를
      // 던지지 않고 `withheld`로 닫으므로 배정 장애가 공고 목록까지 503으로 만들지 않는다.
      this.amountAccess.forWorkspace({
        workspaceId,
        auctionAttemptIds: listing.auctions.filter((auction) => auction.baseAmount !== null).map((auction) => auction.auctionAttemptId),
      }),
    ]);
    // 옛 학습 칸 하나는 업체로 이어진 첫 사업장의 결정이다. 사업장 값 칸은 사업장마다 자기 업체의 결정을 쓴다(#827).
    // 값을 나누는 계정에서는 이 칸을 끈다. 첫 사업장의 나누기 전 값이 나가고 장부에도 남아, 그 공고가 켜기 전에 본 공고로 읽힌다(ADR 0142).
    const hidesFirm = this.accountValues.hidesValues(valued?.businesses.length ?? 0);
    const learned = !input.includeLearnedPick ? null : hidesFirm ? { kind: "off" as const } : firstDecision(valued);
    const ledgerEntries: BidDisplayEntry[] = [];
    const ungated = listing.auctions.map((auction) => rowOf(auction, decision, habit, learned));
    // 값 칸은 막히기 전의 규칙 칸으로 고른다. 배정이 막힌 줄은 값 칸이 스스로 이용권 없음으로 닫는다.
    const rowAccessOf = (auction: OpenAuctionRecord) => auction.baseAmount === null ? null : accessOf(access, auction.auctionAttemptId);
    // 사업장 값 칸과 모델 목록은 계정의 사업장 전부로 한 번 정한 값을 함께 쓴다(ADR 0142). 목록은 공고를 연 것이 아니라 배정하지 않는다.
    const values = valued !== null && (input.includeBusinessValues || input.includeBusinessCells || wantsModels)
      ? await this.accountValues.decide({
        workspaceId,
        asOf,
        valued,
        rows: ungated.map((row) => ({ auction: row.auction, access: rowAccessOf(row.auction), rule: row.rule })),
        purpose: { kind: "list" },
      })
      : null;
    const cellRows = input.includeBusinessCells && valued !== null && values !== null && areas.businessAreas !== null
      ? await businessCellRows({
        rows: ungated,
        valued,
        values,
        businesses: areas.businessAreas,
        selectedBusinessIds: areas.selectedBusinessIds,
        itemHistory: this.itemHistory,
        asOf,
      })
      : null;
    if (cellRows !== null) ledgerEntries.push(...cellRows.ledgerEntries);
    const modelsOf = (auction: OpenAuctionRecord): { valueModels?: readonly BusinessValueModelsRecord[] } =>
      !wantsModels || valued === null || values === null
        ? {}
        : { valueModels: businessValueModelsFor(valued, auction, rowAccessOf(auction), values) };
    const rows = ungated.map((row, index) => {
      const { auction } = row;
      const businessCells = cellRows?.cells[index] ?? null;
      if (!input.includeBusinessValues || valued === null || values === null) return { ...gated(row, access), businessCells, ...modelsOf(auction) };
      const businessValues = valued.businesses.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        value: values.of(auction.auctionAttemptId, business.registeredBusinessId),
      }));
      ledgerEntries.push(...businessValueLedgerEntries(auction, row.rule, businessValues.map((entry) => entry.value)));
      return { ...gated(row, access), businessValues, businessCells, ...modelsOf(auction) };
    });
    const record: MyBidBoardRecord = {
      state: "confirmed",
      asOf,
      closesBeforeDate: listing.closesBeforeDate,
      decision,
      habit,
      browse: null,
      businessAreas: areas.businessAreas,
      learned,
      amountAccessRequested: input.includeAmountAccess,
      rows,
      truncated: listing.truncated,
      page: pageOf(input, listing, asOf),
    };
    // 화면에 내보낸 금액을 장부에 남긴다(ADR 0068). 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다. 사업장 값 칸을 그리는
    // 화면은 그 칸만 보이므로 장부도 그 칸이 고른 방법만 남긴다 — 보이지 않은 맞춤·규칙 줄을 남기면 복기가 보이지 않은 값을 대조한다.
    const showsCells = (input.includeBusinessValues || input.includeBusinessCells) && valued !== null;
    const entries = showsCells ? ledgerEntries : boardDisplayEntries(record);
    await this.ledger.record({ workspaceId, servedAt: asOf, entries });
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
      areas.length === 0 ? Promise.resolve(emptyListing(asOf)) : listOpenBoard(this.reader, asOf, areas, boardFilter(input)),
      // 지역을 고른 창과 같은 달로 고른다. 따로 시계를 읽으면 달이 바뀌는 순간 값과 공고가 다른 창을 본다.
      this.decideMarketPick.decide({ supplierPartyId, month }),
    ]);
    // 학습 맞춤도 스위치 대신 고른 업체 하나로 같은 값 읽기를 쓴다. 장부를 쓰지 않는 것은 위와 같은 이유다. 업체 칸은 옛 학습 칸과 같은
    // 결정을 쓴다 — 따로 읽으면 두 칸이 다른 스냅샷의 값 표를 본다.
    const valued = input.includeLearnedPick || input.includeFirmCell
      ? await this.decideLearnedPick.decide({ scope: { kind: "firm", supplierPartyId }, month, auctionAttemptIds: learnedTargets(listing.auctions) })
      : null;
    const learned = input.includeLearnedPick ? valued : null;
    const rows = listing.auctions.map((auction) => rowOf(auction, decision, null, learned));
    const firmCells = input.includeFirmCell && valued !== null
      ? await firmCellRows({
        rows,
        supplierPartyId,
        learned: valued,
        areas: firm.market.areas.map((entry) => entry.area),
        itemHistory: this.itemHistory,
        asOf,
      })
      : null;
    return {
      state: "confirmed",
      asOf,
      closesBeforeDate: listing.closesBeforeDate,
      decision,
      habit: null,
      browse: firm,
      businessAreas: null,
      learned,
      amountAccessRequested: false,
      rows: rows.map((row, index) => ({ ...row, firmCell: firmCells?.[index] ?? null })),
      truncated: listing.truncated,
      page: pageOf(input, listing, asOf),
    };
  }

  /**
   * 목록 지역이다. 사업장 기준이면 사업장마다의 코드를 합친다 — 사업장 하나라도 그 지역에서 넣을 수 있으면 계정이 넣을 공고다. 코드는
   * 넓히지 않고 그대로 쓴다(경남/김해시를 받은 사업장에 경남/전체를 더하지 않는다, AGENTS 6).
   */
  private async boardAreas(input: GetMyBidBoardInput, asOf: Temporal.Instant): Promise<BoardAreas> {
    const workspaceId = input.principal.workspace.workspaceId;
    if (input.areaBasis === "business") {
      const businessAreas = await this.businessAreas.read(workspaceId, businessAreaWindowOf(asOf));
      // 소유 확인은 지역을 읽은 같은 등록 목록으로 한다. 남의 사업장이면 목록을 읽기 전에 403으로 끊는다.
      const scope = resolveBidBoardScope(businessAreas, input.conditions);
      return { kind: "areas", codeValueIds: scope.codeValueIds, businessAreas, selectedBusinessIds: input.conditions.businessIds };
    }
    const preference = await this.regions.readPreference(workspaceId);
    if (preference.confirmedAt === null) return { kind: "unconfirmed" };
    return { kind: "areas", codeValueIds: preference.areas.map((area) => area.codeValueId), businessAreas: null, selectedBusinessIds: null };
  }
}

function boardFilter(input: GetMyBidBoardInput) {
  const { conditions } = input;
  return {
    itemAtoms: conditions.itemAtoms,
    includeUnknownItem: conditions.includeUnknownItem,
    searchText: conditions.searchText,
    due: conditions.due,
    auctionAttemptIds: input.rereadIds,
    page: input.page,
  };
}

function pageOf(input: GetMyBidBoardInput, listing: BoardListing, asOf: Temporal.Instant) {
  if (input.page === null) return null;
  return { nextCursor: listing.nextCursor, openAuctionBuildId: listing.openAuctionBuildId, valueLedgerAt: asOf };
}

function firstDecision(valued: WorkspaceLearnedPick | null): LearnedPickDecision | null {
  if (valued === null) return null;
  const [first] = valued.firms.values();
  return first ?? { kind: "off" };
}

/** 학습 맞춤은 값을 낼 수 있는 공고(하한율 90%, 기초금액 관측)만 묻는다. */
function learnedTargets(auctions: readonly OpenAuctionRecord[]): bigint[] {
  return auctions
    .filter((auction) => auction.floorRate === LEARNED_PICK_FLOOR_RATE && auction.baseAmount !== null)
    .map((auction) => auction.auctionAttemptId);
}

/** 판정 map에 빠진 줄은 받는다고 보지 않는다(`gated`와 같은 fail-closed). */
function accessOf(access: ReadonlyMap<bigint, AuctionAmountAccess>, auctionAttemptId: bigint): AuctionAmountAccess {
  return access.get(auctionAttemptId) ?? { kind: "withheld", reason: "unavailable" };
}

/** 요청 시각까지 거슬러 `BUSINESS_AREA_LOOKBACK_MONTHS`달이다. KST 달력으로 빼야 월말 요청이 하루 밀리지 않는다. */
export function businessAreaWindowOf(asOf: Temporal.Instant): BusinessAreaWindow {
  return {
    openedFrom: asOf.toZonedDateTimeISO(KST_TIME_ZONE).subtract({ months: BUSINESS_AREA_LOOKBACK_MONTHS }).toInstant(),
    openedBefore: asOf,
  };
}

/**
 * 맡지 않은 줄의 금액 칸을 모두 비운다. 판정이 없는 줄(기초금액 미관측)은 이미 금액이 없다. 판정 map에 빠진 줄은 받는다고 보지 않는다
 * — 빠진 까닭을 모르는 채로 금액을 내면 fail-closed가 깨진다.
 */
function gated(row: MyBidBoardRowRecord, access: ReadonlyMap<bigint, AuctionAmountAccess>): MyBidBoardRowRecord {
  if (row.auction.baseAmount === null) return row;
  const amountAccess = accessOf(access, row.auction.auctionAttemptId);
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
  if (baseAmount === null) {
    return {
      auction, rule: null, market: null, morningHabit: null, learnedPick: null, amountAccess: null, businessValues: null, businessCells: null,
      firmCell: null,
    };
  }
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
  return { auction, rule, market, morningHabit, learnedPick, amountAccess: null, businessValues: null, businessCells: null, firmCell: null };
}
