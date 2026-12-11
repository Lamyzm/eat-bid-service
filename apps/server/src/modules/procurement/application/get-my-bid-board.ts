/**
 * @module 책임: 요청자 워크스페이스의 관심 지역이나 등록 사업장의 지역(또는 운영자가 둘러보는 업체 하나가 넣은 지역)에서 앞으로 30일 안에 마감하는(사실상 열린)
 * 하한율 90·88 공고를 고르고, 공고마다 전국 공식·이번 달 맞춤 금액(두 장·한 장·예비)과 요청하면 아침 갱신·학습 맞춤 금액을 계산하는
 * 오늘 투찰 use case와 그 내부 record를 소유한다. 금액은 그 공고를 요청 워크스페이스의 시장 자리가 맡은 줄에만 싣는다(ADR 0071 결정 9).
 * 요청하면 사업장마다 값 칸 하나를 확장과 같은 판정(`businessValueFor`)으로 싣는다(#533).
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
import { boardDisplayEntries, type BidDisplayEntry, type BidDisplayLedger } from "./bid-display-ledger";
import type { BusinessAreaReader, BusinessAreaRecord, BusinessAreaWindow } from "./business-area-reader";
import { businessValueFor, businessValueLedgerEntries, type BusinessValueRecord } from "./decide-business-value";
import {
  decisionForBusiness,
  learnedPickFor,
  type DecideLearnedPick,
  type LearnedPickCellRecord,
  type LearnedPickDecision,
  type LearnedPickScope,
  type WorkspaceLearnedPick,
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
import { emptyListing, listOpenBoard } from "./open-board-listing";
import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { OperatorFirmMarketRecord, OperatorFirmReader } from "./operator-firm-reader";
import { firmMarketWindowOf, OperatorFirmNotFound } from "./operator-firms";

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
}

export interface BusinessValueCellRecord {
  readonly registeredBusinessId: bigint;
  readonly value: BusinessValueRecord;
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
  };

export interface GetMyBidBoardInput {
  readonly principal: ResolvedPrincipal;
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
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
}

type BoardAreas =
  | { readonly kind: "unconfirmed" }
  | { readonly kind: "areas"; readonly codeValueIds: readonly bigint[]; readonly businessAreas: readonly BusinessAreaRecord[] | null };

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
    const areas = await this.boardAreas(input, asOf);
    if (areas.kind === "unconfirmed") return { state: "unconfirmed", asOf };

    // 사업장 지역이 하나도 없으면 목록을 읽지 않는다. 빈 지역 목록은 목록 reader에서 "지역 미관측 공고만"이 되어 사업장과 무관한
    // 공고가 남는다. 관심 지역 갈래는 옛 동작을 그대로 둔다.
    const listing = areas.businessAreas !== null && areas.codeValueIds.length === 0
      ? emptyListing(asOf)
      : await listOpenBoard(this.reader, asOf, areas.codeValueIds, input);
    // 배수는 공고와 무관해 한 번만 고른다. 하한율이 섞여 있어 하한율을 넘기지 않는다. 세 결정과 배정 판정은 서로 기다릴 이유가 없다.
    const workspaceId = input.principal.workspace.workspaceId;
    const wantsLearned = input.includeLearnedPick || input.includeBusinessValues;
    const [decision, habit, valued, access] = await Promise.all([
      this.decideMarketPick.decide({ workspaceId }),
      input.includeMorningHabit ? this.decideMorningHabit.decide({ workspaceId }) : Promise.resolve(null),
      // 학습 칸과 사업장 값 칸은 같은 결정을 쓴다. 따로 부르면 두 칸이 다른 스냅샷의 등록 목록을 볼 수 있다.
      wantsLearned
        ? this.decideLearnedPick.decideForWorkspace({ workspaceId, month: kstMonthOf(asOf), auctionAttemptIds: learnedTargets(listing.auctions) })
        : Promise.resolve(null),
      // 순서가 권한 경계다(ADR 0071 결정 3): 배정을 먼저 기록하고, 맡은 줄에만 금액을 싣고, 그 응답을 장부에 남긴다. 판정은 실패를
      // 던지지 않고 `withheld`로 닫으므로 배정 장애가 공고 목록까지 503으로 만들지 않는다.
      this.amountAccess.forWorkspace({
        workspaceId,
        auctionAttemptIds: listing.auctions.filter((auction) => auction.baseAmount !== null).map((auction) => auction.auctionAttemptId),
      }),
    ]);
    // 옛 학습 칸 하나는 업체로 이어진 첫 사업장의 결정이다. 사업장 값 칸은 사업장마다 자기 업체의 결정을 쓴다(#827).
    const learned = input.includeLearnedPick ? firstDecision(valued) : null;
    const ledgerEntries: BidDisplayEntry[] = [];
    const rows = listing.auctions.map((auction) => {
      const row = rowOf(auction, decision, habit, learned);
      if (!input.includeBusinessValues || valued === null) return gated(row, access);
      // 값 칸은 막히기 전의 규칙 칸으로 고른다. 배정이 막힌 줄은 값 칸이 스스로 이용권 없음으로 닫는다.
      const rowAccess = auction.baseAmount === null ? null : accessOf(access, auction.auctionAttemptId);
      const values = valued.businesses.map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        value: businessValueFor({ auction, business, access: rowAccess, learned: decisionForBusiness(valued, business), rule: row.rule }),
      }));
      ledgerEntries.push(...businessValueLedgerEntries(auction, row.rule, values.map((entry) => entry.value)));
      return { ...gated(row, access), businessValues: values };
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
    };
    // 화면에 내보낸 금액을 장부에 남긴다(ADR 0068). 장부는 던지지 않는다 — 실패해도 이 응답은 그대로 나간다. 사업장 값 칸을 그리는
    // 화면은 그 칸만 보이므로 장부도 그 칸이 고른 방법만 남긴다 — 보이지 않은 맞춤·규칙 줄을 남기면 복기가 보이지 않은 값을 대조한다.
    const entries = input.includeBusinessValues && valued !== null ? ledgerEntries : boardDisplayEntries(record);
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
      areas.length === 0 ? Promise.resolve(emptyListing(asOf)) : listOpenBoard(this.reader, asOf, areas, input),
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
      businessAreas: null,
      learned,
      amountAccessRequested: false,
      rows: listing.auctions.map((auction) => rowOf(auction, decision, null, learned)),
      truncated: listing.truncated,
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
      const codeValueIds = [...new Set(businessAreas.flatMap((business) => business.areas.map((area) => area.codeValueId)))];
      return { kind: "areas", codeValueIds, businessAreas };
    }
    const preference = await this.regions.readPreference(workspaceId);
    if (preference.confirmedAt === null) return { kind: "unconfirmed" };
    return { kind: "areas", codeValueIds: preference.areas.map((area) => area.codeValueId), businessAreas: null };
  }

  /** 목록과 같은 기준 시각의 달로 물러설 맞춤을 고른다. */
  private async learned(
    input: GetMyBidBoardInput,
    scope: LearnedPickScope,
    asOf: Temporal.Instant,
    auctions: readonly OpenAuctionRecord[],
  ): Promise<LearnedPickDecision | null> {
    if (!input.includeLearnedPick) return null;
    return await this.decideLearnedPick.decide({ scope, month: kstMonthOf(asOf), auctionAttemptIds: learnedTargets(auctions) });
  }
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
    return { auction, rule: null, market: null, morningHabit: null, learnedPick: null, amountAccess: null, businessValues: null };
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
  return { auction, rule, market, morningHabit, learnedPick, amountAccess: null, businessValues: null };
}
