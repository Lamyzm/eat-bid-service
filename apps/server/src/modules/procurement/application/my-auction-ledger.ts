/**
 * @module 책임: 결과 화면 `내 공고` — 요청 계정의 고른 사업장들이 고른 개찰 달에 넣은 공고 장부 한 쪽과 달 칩·결과 칩 건수 — 를 한 읽기
 * 스냅샷에서 모으는 use case를 소유한다(04-results §4.2 ①).
 *
 * 줄 하나(공고 × 사업장)는 사업장별 장부와 같은 사실·같은 규칙(`auction-ledger-row`)으로 만들고, 그 위에 결과 말(`my-auction-ledger-result`)만
 * 더한다. 사업장마다 장부를 따로 부르면 업체 10곳 계정의 요청이 10배가 되고 합치는 정렬·쪽 나눔을 web이 하게 된다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonthOf, kstMonthsBetween, kstMonthStart, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "./auction-ledger-reader";
import {
  AUCTION_LEDGER_CALCULATION_VERSION,
  eatbidOf,
  insidePass,
  ledgerRoundRowFacts,
  ledgerRowFacts,
  roundWinnerOf,
  type AuctionLedgerRowRecord,
  type LedgerRowFacts,
} from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import type { LedgerMonthKeyRecord, LedgerRowKey, MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "./my-auction-ledger-result";

/** 한 쪽의 줄 수다. 공개 계약 `myAuctionLedgerPageSize`와 같다. */
export const MY_AUCTION_LEDGER_PAGE_SIZE = 100;
/** 달 칩이 싣는 달 수다. 공개 계약 `myAuctionLedgerChipMonths`와 같다. */
export const MY_AUCTION_LEDGER_CHIP_MONTHS = 12;

export interface MyLedgerBusiness {
  readonly registeredBusinessId: bigint;
  /** 원본 업체로 이어지지 않았으면 null이다. 그 사업장은 명단 줄이 없고 확장 관측 줄만 있을 수 있다. */
  readonly supplierPartyId: bigint | null;
}

export interface MyAuctionLedgerQuery {
  /** null이면 서버 시계의 이번 KST 달이다. */
  readonly month: KstMonth | null;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly result: MyAuctionLedgerResult | null;
  readonly searchText: string | null;
  readonly cursor: { readonly auctionAttemptId: bigint; readonly registeredBusinessId: bigint } | null;
  readonly ids: readonly bigint[] | null;
}

export type MyAuctionLedgerRowRecord = AuctionLedgerRowRecord & { readonly result: MyAuctionLedgerResult };

export interface MyAuctionLedgerSummary {
  readonly total: number;
  readonly won: number;
  readonly aboveFloor: number;
  readonly belowFloor: number;
  readonly failed: number;
  readonly unknown: number;
  readonly rosterPending: number;
}

export interface MyAuctionLedgerRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly month: KstMonth;
  readonly months: readonly { readonly month: KstMonth; readonly count: number }[];
  readonly insidePass: boolean;
  readonly businesses: readonly { readonly registeredBusinessId: bigint; readonly linked: boolean }[];
  readonly summary: MyAuctionLedgerSummary;
  readonly rows: readonly MyAuctionLedgerRowRecord[];
  readonly nextCursor: { readonly auctionAttemptId: bigint; readonly registeredBusinessId: bigint } | null;
  readonly roundSummaryBuildId: bigint | null;
  readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

/** `cursor`와 `ids`를 함께 보냈거나 `cursor`의 줄이 장부에 없다. 입력 오류라 400이다. */
export class MyAuctionLedgerQueryInvalid extends Error {
  constructor(readonly reason: "cursor-with-ids" | "cursor-not-found") {
    super(`My auction ledger query is invalid: ${reason}`);
    this.name = "MyAuctionLedgerQueryInvalid";
  }
}

export type MyAuctionLedgerFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden | MyAuctionLedgerQueryInvalid;

/**
 * 계정의 활성 등록 사업장 중 고른 것이다. 하나라도 이 계정의 것이 아니면 읽기 전에 403이다 — 남의 사업장 id로 그 업체의 장부가 새지 않게,
 * 있는지 없는지도 404로 가르지 않는다.
 */
export async function selectMyLedgerBusinesses(
  reader: RegisteredBusinessReader,
  snapshot: TransactionHandle,
  workspaceId: bigint,
  businessIds: readonly bigint[] | null,
): Promise<readonly MyLedgerBusiness[]> {
  const registered = (await reader.list(snapshot, workspaceId)).map((business) => ({
    registeredBusinessId: business.registeredBusinessId,
    supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
  }));
  return pickMyLedgerBusinesses(registered, businessIds);
}

/** 고른 사업장을 등록 목록에서 고른다. 목록 밖 id가 하나라도 있으면 403이다. */
export function pickMyLedgerBusinesses(registered: readonly MyLedgerBusiness[], businessIds: readonly bigint[] | null): readonly MyLedgerBusiness[] {
  if (businessIds === null) return registered;
  const owned = new Set(registered.map((business) => business.registeredBusinessId));
  if (businessIds.some((id) => !owned.has(id))) throw new RegisteredBusinessForbidden();
  return registered.filter((business) => businessIds.includes(business.registeredBusinessId));
}

export function partiesOf(businesses: readonly MyLedgerBusiness[]): bigint[] {
  return [...new Set(businesses.flatMap((business) => business.supplierPartyId === null ? [] : [business.supplierPartyId]))];
}

/** 열쇠 하나를 고른 사업장의 줄 키로 편다. 업체 하나가 사업장 둘에 이어져 있으면 줄도 둘이다(사업장별 장부와 같다). */
export function rowKeysOf(key: LedgerRowKey, businesses: readonly MyLedgerBusiness[]): bigint[] {
  if (key.source === "observation") {
    return businesses.some((business) => business.registeredBusinessId === key.registeredBusinessId) ? [key.registeredBusinessId] : [];
  }
  return businesses.filter((business) => business.supplierPartyId === key.supplierPartyId).map((business) => business.registeredBusinessId);
}

/** 창은 고른 달이고 끝을 지금으로 자른다 — 아직 개찰하지 않은 회차(예정 개찰 시각만 있는 회차)는 결과가 없다. */
export function monthWindow(month: KstMonth, asOf: Temporal.Instant): AuctionLedgerWindow {
  const end = kstMonthStart(shiftKstMonth(month, 1));
  return { openedFrom: kstMonthStart(month), openedBefore: Temporal.Instant.compare(end, asOf) <= 0 ? end : asOf };
}

const isEmpty = (window: AuctionLedgerWindow) => Temporal.Instant.compare(window.openedFrom, window.openedBefore) >= 0;

interface Candidate {
  readonly registeredBusinessId: bigint;
  readonly facts: LedgerRowFacts;
  readonly result: MyAuctionLedgerResult;
  /** 학습 값을 물을 업체 사실이다. 업체로 이어지지 않은 사업장의 확장 관측 줄은 없다. */
  readonly partyFact: AuctionLedgerFactRecord | null;
  readonly winnerOf: AuctionLedgerFactRecord["winnerParty"];
}

interface SnapshotRead {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roundSummaryBuildId: bigint | null;
  readonly roster: readonly AuctionLedgerFactRecord[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
  readonly monthKeys: readonly LedgerMonthKeyRecord[];
  readonly passPeriods: readonly AccountPassPeriod[];
}

function isFailure(cause: unknown): cause is RegisteredBusinessForbidden | MyAuctionLedgerQueryInvalid {
  return cause instanceof RegisteredBusinessForbidden || cause instanceof MyAuctionLedgerQueryInvalid;
}

export class GetMyAuctionLedger {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly ledger: AuctionLedgerReader,
    private readonly reader: MyAuctionLedgerReader,
    private readonly learned: LearnedPickReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly query: MyAuctionLedgerQuery }): Effect.Effect<MyAuctionLedgerRecord, MyAuctionLedgerFailure> {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.query),
      catch: (cause) => isFailure(cause) ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(workspaceId: bigint, query: MyAuctionLedgerQuery): Promise<MyAuctionLedgerRecord> {
    if (query.cursor !== null && query.ids !== null) throw new MyAuctionLedgerQueryInvalid("cursor-with-ids");
    // 요청당 한 번 읽는다. 창의 끝과 이용권 달, 달 칩의 끝 달이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const month = query.month ?? kstMonthOf(asOf);
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, workspaceId, query.businessIds, month, asOf));
    const all = candidatesOf(read).filter((candidate) => matchesSearch(candidate.facts, query.searchText));
    const summary = summaryOf(all);
    const ordered = all
      .filter((candidate) => query.ids === null || query.ids.includes(candidate.facts.auctionAttemptId))
      .filter((candidate) => query.result === null || candidate.result === query.result)
      .sort(newestFirst);
    const page = pageOf(ordered, query);
    const lookups = await this.lookups(page.rows, read.passPeriods);
    return {
      asOf,
      calculationVersion: AUCTION_LEDGER_CALCULATION_VERSION,
      month,
      months: monthsOf(read, asOf),
      insidePass: insidePass(read.passPeriods, kstMonthStart(month)),
      businesses: read.selected.map((business) => ({ registeredBusinessId: business.registeredBusinessId, linked: business.supplierPartyId !== null })),
      summary,
      rows: page.rows.map((candidate) => rowOf(candidate, read.passPeriods, lookups.byParty)),
      nextCursor: page.nextCursor,
      roundSummaryBuildId: read.roundSummaryBuildId,
      learnedValueBuild: lookups.valueBuild,
    };
  }

  private async readSnapshot(
    handle: TransactionHandle,
    workspaceId: bigint,
    businessIds: readonly bigint[] | null,
    month: KstMonth,
    asOf: Temporal.Instant,
  ): Promise<SnapshotRead> {
    // 소유 판정을 사실 조회보다 먼저 한다.
    const selected = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, businessIds);
    const passPeriods = await this.ledger.listPassPeriods(handle, workspaceId);
    const roundSummaryBuildId = await this.ledger.activeRoundSummaryBuildId(handle);
    const supplierPartyIds = partiesOf(selected);
    const registeredBusinessIds = selected.map((business) => business.registeredBusinessId);
    const empty = { selected, roundSummaryBuildId, roster: [], observed: [], monthKeys: [], passPeriods };
    if (roundSummaryBuildId === null || selected.length === 0) return empty;
    const throughMonth = kstMonthOf(asOf);
    const monthKeys = await this.reader.listMonthKeys(handle, {
      ...monthWindow(shiftKstMonth(throughMonth, 1 - MY_AUCTION_LEDGER_CHIP_MONTHS), asOf),
      openedBefore: monthWindow(throughMonth, asOf).openedBefore,
      supplierPartyIds,
      registeredBusinessIds,
    });
    const window = monthWindow(month, asOf);
    if (isEmpty(window)) return { ...empty, monthKeys };
    const roster = await this.reader.findRosterFacts(handle, { ...window, supplierPartyIds });
    const observed = await this.reader.findObservedRounds(handle, { ...window, registeredBusinessIds });
    return { selected, roundSummaryBuildId, roster, observed, monthKeys, passPeriods };
  }

  /**
   * 학습 값은 쪽 줄 중 하한율 90이고 이용권 안인 회차만 묻는다 — 장부 한 달 전체가 아니라 보일 줄만이다. 값 읽기가 실패하면 503이다.
   * "계산 안 됨"으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
   */
  private async lookups(rows: readonly Candidate[], passPeriods: readonly AccountPassPeriod[]): Promise<{
    readonly byParty: ReadonlyMap<bigint, ReadonlyMap<bigint, LearnedPickLookup>>;
    readonly valueBuild: MyAuctionLedgerRecord["learnedValueBuild"];
  }> {
    const wanted = new Map<bigint, Set<bigint>>();
    for (const { partyFact } of rows) {
      if (partyFact === null || partyFact.floorRate !== LEARNED_PICK_FLOOR_RATE || !insidePass(passPeriods, partyFact.openedAt)) continue;
      wanted.set(partyFact.supplierPartyId, (wanted.get(partyFact.supplierPartyId) ?? new Set()).add(partyFact.auctionAttemptId));
    }
    const byParty = new Map<bigint, ReadonlyMap<bigint, LearnedPickLookup>>();
    let valueBuild: MyAuctionLedgerRecord["learnedValueBuild"] = null;
    for (const [supplierPartyId, auctions] of wanted) {
      const values = await this.learned.read({ supplierPartyId, auctionAttemptIds: [...auctions] });
      byParty.set(supplierPartyId, values.byAuction);
      valueBuild ??= values.valueBuild;
    }
    return { byParty, valueBuild };
  }
}

/**
 * 명단 줄과 확장 관측 줄을 한 장부로 합친다. 같은 (공고, 사업장)에 명단 줄이 있으면 그것이 줄이다 — 관측 줄은 명단이 아직 없거나 명단에 그
 * 업체 줄이 없을 때만 남는다.
 */
function candidatesOf(read: SnapshotRead): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const fact of read.roster) {
    const facts = ledgerRowFacts(fact);
    for (const registeredBusinessId of rowKeysOf({ source: "roster", auctionAttemptId: fact.auctionAttemptId, supplierPartyId: fact.supplierPartyId }, read.selected)) {
      seen.add(keyText(fact.auctionAttemptId, registeredBusinessId));
      candidates.push({ registeredBusinessId, facts, result: myAuctionLedgerResultOf(facts, fact.rosterObserved), partyFact: fact, winnerOf: fact.winnerParty });
    }
  }
  for (const { registeredBusinessId, round } of read.observed) {
    const key = keyText(round.auctionAttemptId, registeredBusinessId);
    if (seen.has(key)) continue;
    seen.add(key);
    const party = read.selected.find((business) => business.registeredBusinessId === registeredBusinessId)?.supplierPartyId ?? null;
    const facts = ledgerRoundRowFacts(round);
    candidates.push({
      registeredBusinessId,
      facts,
      result: myAuctionLedgerResultOf(facts, round.rosterObserved),
      // 업체로 이어진 사업장이면 그 업체의 사실이다 — 이 업체는 이 회차 명단에 줄이 없다(넣은 줄 0).
      partyFact: party === null ? null : { ...round, supplierPartyId: party },
      winnerOf: round.winnerParty,
    });
  }
  return candidates;
}

function rowOf(
  candidate: Candidate,
  passPeriods: readonly AccountPassPeriod[],
  byParty: ReadonlyMap<bigint, ReadonlyMap<bigint, LearnedPickLookup>>,
): MyAuctionLedgerRowRecord {
  const passed = insidePass(passPeriods, candidate.facts.openedAt);
  const { partyFact } = candidate;
  const eatbid = partyFact === null
    ? passed ? { state: "none", reason: "not-computed" } as const : { state: "none", reason: "outside-pass" } as const
    : eatbidOf(partyFact, passed, byParty.get(partyFact.supplierPartyId)?.get(partyFact.auctionAttemptId));
  const winner = roundWinnerOf({ winnerParty: candidate.winnerOf }, candidate.facts.outcome);
  return {
    ...candidate.facts,
    registeredBusinessId: candidate.registeredBusinessId,
    eatbid,
    ...(winner === undefined ? {} : { winner }),
    result: candidate.result,
  };
}

/** 학교·기관 이름, 공고 제목, 공고번호 안의 부분일치다. 대소문자를 가리지 않는다. */
function matchesSearch(facts: LedgerRowFacts, searchText: string | null): boolean {
  if (searchText === null) return true;
  const needle = searchText.toLocaleLowerCase("ko-KR");
  return [facts.organizationLabel, facts.title, facts.displayBidNo]
    .some((text) => text !== null && text.toLocaleLowerCase("ko-KR").includes(needle));
}

function summaryOf(candidates: readonly Candidate[]): MyAuctionLedgerSummary {
  const count = (result: MyAuctionLedgerResult) => candidates.filter((candidate) => candidate.result === result).length;
  return {
    total: candidates.length,
    won: count("won"),
    aboveFloor: count("above-floor"),
    belowFloor: count("below-floor"),
    failed: count("failed"),
    unknown: count("unknown"),
    rosterPending: count("roster-pending"),
  };
}

/** 개찰 늦은 순이다. 같은 시각이면 공고 id, 같은 공고면 사업장 id 큰 순 — 쪽 키가 줄 하나를 정확히 가리키게 끝까지 정한다. */
function newestFirst(left: Candidate, right: Candidate): number {
  const byTime = Temporal.Instant.compare(right.facts.openedAt, left.facts.openedAt);
  if (byTime !== 0) return byTime;
  if (left.facts.auctionAttemptId !== right.facts.auctionAttemptId) return left.facts.auctionAttemptId < right.facts.auctionAttemptId ? 1 : -1;
  if (left.registeredBusinessId === right.registeredBusinessId) return 0;
  return left.registeredBusinessId < right.registeredBusinessId ? 1 : -1;
}

function pageOf(ordered: readonly Candidate[], query: MyAuctionLedgerQuery): {
  readonly rows: readonly Candidate[];
  readonly nextCursor: MyAuctionLedgerRecord["nextCursor"];
} {
  // 다시 읽기는 받은 키만이라 쪽을 나누지 않는다(계약이 id를 100개까지만 받는다).
  if (query.ids !== null) return { rows: ordered, nextCursor: null };
  let start = 0;
  if (query.cursor !== null) {
    const { auctionAttemptId, registeredBusinessId } = query.cursor;
    const at = ordered.findIndex((candidate) => candidate.facts.auctionAttemptId === auctionAttemptId && candidate.registeredBusinessId === registeredBusinessId);
    // 키의 줄이 사라졌으면 빈 쪽으로 위장하지 않는다 — "끝"과 "장부가 바뀜"을 가르지 못한다.
    if (at < 0) throw new MyAuctionLedgerQueryInvalid("cursor-not-found");
    start = at + 1;
  }
  const rows = ordered.slice(start, start + MY_AUCTION_LEDGER_PAGE_SIZE);
  const last = rows.at(-1);
  const more = start + MY_AUCTION_LEDGER_PAGE_SIZE < ordered.length;
  return {
    rows,
    nextCursor: more && last !== undefined ? { auctionAttemptId: last.facts.auctionAttemptId, registeredBusinessId: last.registeredBusinessId } : null,
  };
}

/** 달 칩이다. 표와 같은 합치기 규칙(같은 공고 × 사업장은 한 줄)으로 세고, 0건 달도 싣는다. */
function monthsOf(read: SnapshotRead, asOf: Temporal.Instant): MyAuctionLedgerRecord["months"] {
  const throughMonth = kstMonthOf(asOf);
  const months = kstMonthsBetween(shiftKstMonth(throughMonth, 1 - MY_AUCTION_LEDGER_CHIP_MONTHS), throughMonth);
  const keys = new Map<string, Set<string>>(months.map((month) => [month, new Set()]));
  for (const { month, key } of read.monthKeys) {
    for (const registeredBusinessId of rowKeysOf(key, read.selected)) keys.get(month)?.add(keyText(key.auctionAttemptId, registeredBusinessId));
  }
  return months.map((month) => ({ month, count: keys.get(month)?.size ?? 0 }));
}

function keyText(auctionAttemptId: bigint, registeredBusinessId: bigint): string {
  return `${auctionAttemptId}-${registeredBusinessId}`;
}
