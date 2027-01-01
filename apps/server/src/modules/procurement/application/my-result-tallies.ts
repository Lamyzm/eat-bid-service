/**
 * @module 책임: 계정의 고른 사업장들이 한 달 구간에 넣은 공고를 결과 장부와 같은 줄·같은 결과 말·같은 다시 계산한 값으로 읽어 달 × 사업장 칸에
 * 담는 읽기를 소유한다. 결과 화면 기간 집계(`GetMyResultPeriods`)와 홈 머리 집계(#1178)가 이 한 읽기를 부른다(ADR 0129 결정 1).
 *
 * 줄은 결과 장부의 줄 규칙(명단 줄과 확장 관측 줄을 (공고, 사업장) 하나로 합침, `mergedLedgerRowsOf`)으로, 결과 말은 장부와 같은
 * `ledgerResultOf`·`myAuctionLedgerResultOf`로, 다시 계산한 값은 장부 `include=replay`와 같은 `AccountReplayValues`로 고른다. 그래서 같은 달이면
 * 장부의 결과 칩과 같은 숫자가 나온다.
 *
 * 읽기는 두 단계다(#1244). 사실과 줄(`readRows`)을 먼저 읽고, 다시 계산한 값은 칸을 만들 때(`readTallies`) 읽는다 — 결과 공고 목록은 거름이 없으면
 * 쪽에 든 공고의 값만 묻는다. 한 번에 다 읽는 `read`는 두 단계를 잇기만 한다. 홈은 홈 줄의 사실과 한 스냅숏에서 읽고 값도 한 번만 물어야 해서, 사실
 * 읽기(`readFacts`)와 계산(`resultRowsOf`, `replayFactsOf`, `talliesOf`)을 따로 부른다(#1586).
 */
import { Temporal, type Clock, type Money } from "@eatbid/domain";

import type { RoundSummaryBasis } from "../../../platform/database/round-summary/round-summary-basis";
import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../platform/event-loop/long-computation";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstCalendarLookup, type KstDate } from "../domain/kst-day";
import { kstMonthOf, kstMonthStart, type KstMonth } from "../domain/kst-month";
import { SELECTABLE_VALUE_MODELS, type SelectableValueModel } from "../domain/value-model-selection";
import type { AccountReplayRecord, AccountReplayValues, PartyReplayFacts } from "../shared/value-split/application/account-replay-values";
import {
  REPLAY_NOT_COMPUTED,
  replayKey,
  replayModelOf,
  type LedgerReplay,
  type ReplayValuesRecord,
} from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "./auction-ledger-reader";
import { ledgerFloorOf, ledgerResultOf, ledgerRoundRowFacts, roundWinnerOf, type LedgerOutcome, type LedgerOwnBid, type LedgerValue } from "./auction-ledger-row";
import { monthWindow, partiesOf, selectMyLedgerBusinesses, type MyLedgerBusiness } from "./my-auction-ledger";
import { mergedLedgerRowsOf } from "./my-auction-ledger-candidates";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "./my-auction-ledger-result";
import type { LedgerResultFactRecord, ResultPeriodReader } from "./result-period-reader";
import { ResultTallies, type ResultSpan } from "./result-period-tally";

export interface MyResultTallyInput {
  /** 이 요청의 긴 계산이다. 긴 기간은 줄이 많아 줄을 도는 일을 모두 이것으로 나누고(#1451), 취소 신호도 여기 들어 있다. */
  readonly work: LongComputation;
  readonly workspaceId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. 하나라도 이 계정의 것이 아니면 읽기 전에 403이다. */
  readonly businessIds: readonly bigint[] | null;
  readonly span: ResultSpan;
  /** 요청이 한 번 읽은 지금이다. 창의 끝을 이 시각으로 자른다 — 아직 개찰하지 않은 회차는 결과가 없다. */
  readonly asOf: Temporal.Instant;
  /** 참이면 공고마다 낙찰 업체를 함께 읽어 칸에 담는다(낙찰 업체 순위, #1242). 결정 없는 회차의 명단을 한 번 더 찾는다. */
  readonly withWinner?: boolean;
  /** 참이면 줄마다 방식(K2·V6·B0)별 다시 계산한 값을 칸에 담는다(값 방식 집계, #1241). 같은 재생 성적 읽기에서 고르므로 읽기가 늘지 않는다. */
  readonly withModels?: boolean;
  /** 있으면 구간 안에서 이 공고만 읽는다. 공고 몇 개를 다시 읽을 때 여러 해의 줄을 모두 읽지 않게 한다. */
  readonly auctionAttemptIds?: readonly bigint[];
}

export interface MyResultTallyRecord {
  readonly selected: readonly MyLedgerBusiness[];
  readonly tallies: ResultTallies;
  /** 읽은 회차 요약의 기준이다. 활성 build가 없으면 null이고 칸이 비어 있다. */
  readonly roundSummary: RoundSummaryBasis | null;
  /** 다시 계산한 값을 읽은 재생 성적 활성 build다. 물을 공고가 없었거나 성적 build가 없으면 null이다. */
  readonly replayBuild: ReplayValuesRecord["build"];
  /** 번호표로 값을 정했으면 그 규칙의 판이다(ADR 0148 결정 9). 스위치가 꺼져 있거나 값을 내는 공고가 없으면 null이다. */
  readonly splitRule: string | null;
}

/** 창은 구간 첫 달 시작부터 끝 달의 장부 달 창(`monthWindow`, 지금에서 자름) 끝까지다 — 결과 장부와 경계를 한 곳에서 정한다. */
export function resultWindow(span: ResultSpan, asOf: Temporal.Instant): AuctionLedgerWindow {
  return { openedFrom: kstMonthStart(span.fromMonth), openedBefore: monthWindow(span.throughMonth, asOf).openedBefore };
}

export interface MyResultFactsInput extends Pick<MyResultTallyInput, "work" | "span" | "asOf" | "withWinner" | "auctionAttemptIds"> {
  /** 부르는 쪽이 이미 소유를 판정한 사업장이다. */
  readonly selected: readonly MyLedgerBusiness[];
}

/** 한 스냅숏에서 읽은 사실이다. 줄은 `resultRowsOf`가 만든다. */
export interface MyResultFactsRecord {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roundSummary: RoundSummaryBasis | null;
  readonly roster: readonly LedgerResultFactRecord[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
}

/** 사실에서 편 줄 하나다. 다시 계산한 값은 아직 없다 — `readTallies`가 고른 공고만 묻는다. */
export interface ResultRow {
  readonly month: KstMonth;
  readonly day: KstDate;
  readonly openedAt: Temporal.Instant;
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly result: MyAuctionLedgerResult;
  /** 이 사업장의 투찰이다(장부 `own`). 확장 관측 줄은 명단에 이 업체 줄이 없어 null이다. */
  readonly own: LedgerOwnBid | null;
  /** 이 공고 하한과 낙찰 값이다(장부 `floor`·`outcome.winning`). 회차의 사실이라 같은 공고의 줄은 모두 같다. */
  readonly floor: LedgerValue | null;
  readonly winning: LedgerValue | null;
  /** 실제로 낙찰했을 때 낸 금액이다. 홈의 낙찰 금액 합이 쓴다. */
  readonly wonAmount: Money | null;
  readonly winnerPartyId: bigint | null;
  /** 다시 계산한 값을 물을 업체 사실이다. 업체로 이어지지 않은 사업장의 확장 관측 줄은 물을 업체가 없다. */
  readonly partyFact: (Pick<LedgerResultFactRecord, "auctionAttemptId" | "floorRate" | "baseAmount" | "openedAt"> & {
    readonly supplierPartyId: bigint;
  }) | null;
}

/** 사실에서 편 줄 전부다. 칸은 `readTallies`나 `talliesOf`가 만든다. */
export interface MyResultRowsRecord {
  readonly workspaceId: bigint;
  readonly selected: readonly MyLedgerBusiness[];
  readonly roundSummary: RoundSummaryBasis | null;
  readonly rows: readonly ResultRow[];
}

export class MyResultTallyReader {
  constructor(
    private readonly businesses: RegisteredBusinessReader,
    private readonly ledger: AuctionLedgerReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    private readonly results: ResultPeriodReader,
    /** 다시 계산한 값의 재료다. 비운 채 부르면 503이다 — 값이 있는 공고를 없다고 말하지 않는다. */
    private readonly replay: AccountReplayValues,
  ) {}

  async read(snapshot: UnitOfWork, input: MyResultTallyInput): Promise<MyResultTallyRecord> {
    return this.readTallies(input.work, await this.readRows(snapshot, input), { withModels: input.withModels === true, replayFor: "all" });
  }

  /** 사실과 줄만 읽는다. 다시 계산한 값은 읽지 않는다. */
  async readRows(snapshot: UnitOfWork, input: MyResultTallyInput): Promise<MyResultRowsRecord> {
    const read = await snapshot.run(async (handle) => {
      // 소유 판정(403)을 사실 조회보다 먼저 한다.
      const selected = await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds);
      return this.readFacts(handle, { ...input, selected });
    });
    return { workspaceId: input.workspaceId, selected: read.selected, roundSummary: read.roundSummary, rows: await resultRowsOf(input.work, read) };
  }

  /**
   * 다시 계산한 값을 읽어(재생 성적 SQL) 줄을 칸에 담는다. `replayFor`가 `"all"`이면 모든 공고, 공고 집합이면 그 공고만 묻는다. 묻지 않은 공고의
   * 값은 계산 전으로 남는다 — 그래서 집합으로 부른 칸의 재생 숫자(`figures().replay`, 방식 비교)는 물은 공고만 센 것이고, 부르는 쪽은 그 칸에서
   * 물은 공고만 읽는다(결과 공고 목록). `withModels`면 방식마다의 값도 담는다(같은 읽기에서 고른다).
   */
  async readTallies(work: LongComputation, read: MyResultRowsRecord, options: TallyOptions): Promise<MyResultTallyRecord> {
    const replay = await this.replay.read({ workspaceId: read.workspaceId, facts: await replayFactsOf(work, read.rows, options.replayFor), work });
    return {
      selected: read.selected, tallies: await talliesOf(work, read.rows, replay, options), roundSummary: read.roundSummary, replayBuild: replay.build, splitRule: replay.splitRule,
    };
  }

  /** 부르는 쪽이 연 스냅숏에서 고른 사업장의 사실을 읽는다. */
  async readFacts(handle: TransactionHandle, input: MyResultFactsInput): Promise<MyResultFactsRecord> {
    const { selected, work, auctionAttemptIds } = input;
    const roundSummary = await this.ledger.roundSummaryBasis(handle);
    const window = resultWindow(input.span, input.asOf);
    const noRounds = roundSummary === null;
    const noBusinesses = selected.length === 0;
    const emptyWindow = Temporal.Instant.compare(window.openedFrom, window.openedBefore) >= 0;
    if (noRounds || noBusinesses || emptyWindow) return { selected, roundSummary, roster: [], observed: [] };
    const supplierPartyIds = partiesOf(selected);
    const roster = supplierPartyIds.length === 0
      ? []
      : await this.results.findRosterResultFacts(handle, { ...window, supplierPartyIds, auctionAttemptIds, withWinner: input.withWinner === true }, work);
    // 확장 관측 줄은 장부와 같은 읽기다. 관측은 확장이 나온 뒤의 공고에만 있어 구간이 길어도 줄이 적다.
    const observed = await this.ledgerRows.findObservedRounds(handle, { ...window, auctionAttemptIds, registeredBusinessIds: selected.map((business) => business.registeredBusinessId) });
    return { selected, roundSummary, roster, observed };
  }
}

/** 명단 줄과 확장 관측 줄을 (공고, 사업장) 하나로 합치고 결과 말을 붙인다. */
export async function resultRowsOf(work: LongComputation, read: MyResultFactsRecord): Promise<readonly ResultRow[]> {
  const calendarOf = kstCalendarLookup();
  const rows = mergedLedgerRowsOf<LedgerResultFactRecord, ResultRow>({
    ...read,
    rosterRow: (fact, registeredBusinessId) => {
      const { outcome, own } = ledgerResultOf(fact);
      return {
        ...calendarOf(fact.openedAt),
        openedAt: fact.openedAt,
        auctionAttemptId: fact.auctionAttemptId,
        registeredBusinessId,
        result: myAuctionLedgerResultOf({ outcome, own }, fact.rosterObserved),
        own,
        floor: ledgerFloorOf(fact),
        winning: winningOf(outcome),
        wonAmount: wonAmountOf(own),
        // 명단 줄의 낙찰 업체 후보는 결과가 낙찰일 때만 낙찰 업체다 — 장부 줄과 같은 판정이다.
        winnerPartyId: roundWinnerOf({ winnerParty: partyOf(fact.winnerPartyId) }, outcome)?.supplierPartyId ?? null,
        partyFact: fact,
      };
    },
    observedRow: ({ registeredBusinessId, round }, party) => ({
      ...calendarOf(round.openedAt),
      openedAt: round.openedAt,
      auctionAttemptId: round.auctionAttemptId,
      registeredBusinessId,
      result: myAuctionLedgerResultOf(ledgerRoundRowFacts(round), round.rosterObserved),
      own: null,
      floor: ledgerFloorOf(round),
      winning: winningOf(ledgerRoundRowFacts(round).outcome),
      // 관측 줄은 명단에 이 업체 줄이 없어 내 값이 없다(`ledgerRoundRowFacts`의 `own`은 늘 null).
      wonAmount: null,
      winnerPartyId: roundWinnerOf({ winnerParty: round.winnerParty }, ledgerRoundRowFacts(round).outcome)?.supplierPartyId ?? null,
      // 업체로 이어진 사업장이면 그 업체의 값을 묻는다 — 장부 줄의 `partyFact`와 같다.
      partyFact: party === null ? null : { ...round, supplierPartyId: party },
    }),
  });
  return work.map(rows, (row) => row);
}

export interface TallyOptions {
  readonly withModels?: boolean;
  readonly replayFor: "all" | ReadonlySet<bigint>;
}

const isAsked = (row: ResultRow, replayFor: TallyOptions["replayFor"]) => replayFor === "all" || replayFor.has(row.auctionAttemptId);

/** 다시 계산한 값을 물을 업체 사실이다. */
export async function replayFactsOf(work: LongComputation, rows: readonly ResultRow[], replayFor: TallyOptions["replayFor"]): Promise<readonly PartyReplayFacts[]> {
  const facts: PartyReplayFacts[] = [];
  for (const row of rows) {
    if (work.due()) await work.turn();
    if (row.partyFact !== null && isAsked(row, replayFor)) facts.push(row.partyFact);
  }
  return facts;
}

/** 이미 읽은 다시 계산한 값으로 줄을 칸에 담는다. `replay`는 `replayFactsOf`가 낸 사실을 모두 물은 답이어야 한다. 빠진 공고는 계산 전으로 센다. */
export async function talliesOf(work: LongComputation, rows: readonly ResultRow[], replay: Pick<AccountReplayRecord, "values" | "unsplit">, options: TallyOptions): Promise<ResultTallies> {
  const tallies = new ResultTallies();
  for (const row of rows) {
    if (work.due()) await work.turn();
    const valued = row.partyFact !== null && isAsked(row, options.replayFor);
    tallies.add({
      month: row.month,
      day: row.day,
      openedAt: row.openedAt,
      auctionAttemptId: row.auctionAttemptId,
      registeredBusinessId: row.registeredBusinessId,
      result: row.result,
      own: row.own,
      floor: row.floor,
      winning: row.winning,
      replay: valued ? replayOf(row, replay.values) : REPLAY_NOT_COMPUTED,
      wonAmount: row.wonAmount,
      winnerPartyId: row.winnerPartyId,
      ...(options.withModels === true && row.partyFact !== null ? { models: valued ? modelsOf(row.partyFact, replay.unsplit) : NO_MODELS } : {}),
    });
  }
  return tallies;
}

/** 결과 기간 reader의 낙찰 업체 후보(id만)를 장부 판정(`roundWinnerOf`)이 읽는 꼴로 옮긴다. 읽지 않았으면 없음으로 둔다. */
function partyOf(winnerPartyId: bigint | null | undefined): AuctionLedgerFactRecord["winnerParty"] {
  if (winnerPartyId === undefined) return undefined;
  return winnerPartyId === null ? null : { supplierPartyId: winnerPartyId, label: null };
}

/** 결과가 낙찰일 때의 낙찰 값이다. 유찰·판정 불가는 null이다. */
function winningOf(outcome: LedgerOutcome): LedgerValue | null {
  return outcome.state === "awarded" ? outcome.winning : null;
}

/** 값을 묻지 않은 줄의 방식 값이다. 방식마다 계산 전이다. */
const NO_MODELS: ReadonlyMap<SelectableValueModel, LedgerReplay> = new Map(SELECTABLE_VALUE_MODELS.map((model) => [model, REPLAY_NOT_COMPUTED]));

/** 낙찰한 명단 줄의 금액이다. */
function wonAmountOf(own: LedgerOwnBid | null): Money | null {
  return own !== null && own.won && own.value !== null ? own.value.amount : null;
}

/** 업체 사실 하나의 방식별 다시 계산한 값이다. 방식 줄이 없으면 그 방식은 계산 전이고 B0로 물러서지 않는다(`replayModelOf`). */
function modelsOf(fact: NonNullable<ResultRow["partyFact"]>, read: ReplayValuesRecord): ReadonlyMap<SelectableValueModel, LedgerReplay> {
  const firm = read.byParty.get(fact.supplierPartyId);
  return new Map(SELECTABLE_VALUE_MODELS.map((model) => [model, replayModelOf(fact, firm, model)]));
}

function replayOf(row: ResultRow, values: ReadonlyMap<string, LedgerReplay>): LedgerReplay {
  if (row.partyFact === null) return REPLAY_NOT_COMPUTED;
  return values.get(replayKey(row.partyFact.supplierPartyId, row.partyFact.auctionAttemptId)) ?? REPLAY_NOT_COMPUTED;
}

/** 지금이 속한 KST 달까지의 구간이다. 아직 오지 않은 달은 싣지 않는다. */
export function spanThrough(fromMonth: KstMonth, clock: Clock): { readonly asOf: Temporal.Instant; readonly span: ResultSpan } {
  const asOf = clock.now();
  return { asOf, span: { fromMonth, throughMonth: kstMonthOf(asOf) } };
}
