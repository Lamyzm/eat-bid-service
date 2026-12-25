/**
 * @module 책임: 결과 화면 `내 공고` — 요청 계정의 고른 사업장들이 고른 개찰 달에 넣은 공고 장부 한 쪽과 달 칩·결과 칩 건수 — 를 한 읽기
 * 스냅샷에서 모으는 use case를 소유한다(04-results §4.2 ①).
 *
 * 줄 하나(공고 × 사업장)는 사업장별 장부와 같은 사실·같은 규칙(`auction-ledger-row`)으로 만들고, 그 위에 결과 말(`my-auction-ledger-result`)만
 * 더한다. 사업장마다 장부를 따로 부르면 업체 10곳 계정의 요청이 10배가 되고 합치는 정렬·쪽 나눔을 web이 하게 된다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummaryBasis } from "../../../platform/database/round-summary/round-summary-basis";
import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstDayAfter, kstDayStart, type KstDate } from "../domain/kst-day";
import { kstMonthOf, kstMonthsBetween, kstMonthStart, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { AccountReplayValues, splitCalculationVersion } from "../shared/value-split/application/account-replay-values";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "./auction-ledger-reader";
import { AUCTION_LEDGER_CALCULATION_VERSION, insidePass, type AuctionLedgerRowRecord } from "./auction-ledger-row";
import { REPLAY_NOT_COMPUTED, replayKey } from "./auction-ledger-replay";
import { ProcurementDependencyUnavailable } from "./failures";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import {
  candidatesOf,
  keyText,
  matchesSearch,
  newestFirst,
  observedCandidatesOf,
  rowKeysOf,
  rowOf,
  soonestFirst,
  summaryOf,
  type Candidate,
} from "./my-auction-ledger-candidates";
import { openingDayOf, type MyAuctionLedgerOpeningDayRecord } from "./my-auction-ledger-opening-day";
import type { LedgerMonthKeyRecord, MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

export { rowKeysOf } from "./my-auction-ledger-candidates";

/** 한 쪽의 줄 수다. 공개 계약 `myAuctionLedgerPageSize`와 같다. */
export const MY_AUCTION_LEDGER_PAGE_SIZE = 100;
/** 달 칩이 싣는 달 수다. 공개 계약 `myAuctionLedgerChipMonths`와 같다. */
export const MY_AUCTION_LEDGER_CHIP_MONTHS = 12;
/** 개찰 전 줄의 상한이다. 공개 계약 `myAuctionLedgerBeforeOpeningMaxRows`와 같다. */
export const MY_AUCTION_LEDGER_BEFORE_OPENING_ROWS = 100;

export interface MyLedgerBusiness {
  readonly registeredBusinessId: bigint;
  /** 원본 업체로 이어지지 않았으면 null이다. 그 사업장은 명단 줄이 없고 확장 관측 줄만 있을 수 있다. */
  readonly supplierPartyId: bigint | null;
}

export interface MyAuctionLedgerQuery {
  /** null이면 `day`의 달, 그것도 없으면 서버 시계의 이번 KST 달이다. */
  readonly month: KstMonth | null;
  /**
   * 주면 그 KST 하루의 줄만 읽는다(#1242, 홈 `이번 달 낙찰` 펼침의 지난달 날짜). 줄·결과 칩 건수·개찰 전 줄이 그 하루로 좁혀지고 달 칩은
   * 그대로다. 달과 같은 달인지는 계약이 검사했다. 없으면(옛 호출) 달 전체다.
   */
  readonly day?: KstDate | null;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly result: MyAuctionLedgerResult | null;
  readonly searchText: string | null;
  readonly cursor: { readonly auctionAttemptId: bigint; readonly registeredBusinessId: bigint } | null;
  readonly ids: readonly bigint[] | null;
  /** 이번 달 아직 개찰하지 않은 내 투찰을 함께 읽는다(`include=before-opening`, #1113). 첫 쪽에서만 읽는다. */
  readonly includeBeforeOpening: boolean;
  /**
   * 이용권 밖 달 줄에 이용권 전 값(`beforePass`)을 싣는다(`include=before-pass`, #1150). 묻지 않으면 줄에 칸 자체가 없다 — 옛 web의 strict
   * parse가 모르는 key에서 깨진다. 지난 공고만 대상이며 개찰 전 줄에는 싣지 않는다(앞으로 넣을 값은 이용권이 있어야 보인다).
   */
  readonly includeBeforePass: boolean;
  /** 결과 머리 개표판의 하루를 함께 낸다(`include=opening-day`, #1143). 첫 쪽에서만 낸다. */
  readonly includeOpeningDay: boolean;
  /** 개찰한 쪽 줄마다 지금 방식으로 다시 계산한 값을 싣는다(`include=replay`, PDR-0034). 개찰 전 줄에는 싣지 않는다. */
  readonly includeReplay?: boolean;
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
  /** 개찰 전 줄이다. 묻지 않았거나 쪽 키·다시 읽기 요청이면 null이다. 줄은 결과 말이 없다 — 결과 union과 섞지 않는다. */
  readonly beforeOpening: { readonly total: number; readonly rows: readonly AuctionLedgerRowRecord[] } | null;
  /** 개표판 하루다. 묻지 않았거나 첫 쪽이 아니면 `not-asked`, 고른 달에 줄이 없으면 null이다. */
  readonly openingDay: MyAuctionLedgerOpeningDayRecord | null | "not-asked";
  /** 결과 줄을 읽은 회차 요약의 기준이다(ADR 0140). 활성 build가 없으면 null이고 줄도 없다. */
  readonly roundSummary: RoundSummaryBasis | null;
  readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  /** 다시 계산한 값을 물었을 때만 있다. 읽은 재생 성적 활성 build이고, 아직 없으면 null이다(AGENTS 7). */
  readonly replayBuild?: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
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

/**
 * 고른 사업장을 등록 목록에서 고른다. 목록 밖 id가 하나라도 있으면 403이다. 장부·지역·넣을 공고 값이 같은 소유 규칙을 쓰도록 등록 id만 보는
 * 꼴로 둔다 — 보안 규칙이 두 벌이면 한쪽만 바뀐다.
 */
export function pickMyLedgerBusinesses<Business extends { readonly registeredBusinessId: bigint }>(
  registered: readonly Business[],
  businessIds: readonly bigint[] | null,
): readonly Business[] {
  if (businessIds === null) return registered;
  const owned = new Set(registered.map((business) => business.registeredBusinessId));
  if (businessIds.some((id) => !owned.has(id))) throw new RegisteredBusinessForbidden();
  return registered.filter((business) => businessIds.includes(business.registeredBusinessId));
}

export function partiesOf(businesses: readonly MyLedgerBusiness[]): bigint[] {
  return [...new Set(businesses.flatMap((business) => business.supplierPartyId === null ? [] : [business.supplierPartyId]))];
}

/**
 * 개찰 전 창은 지금부터 고른 달 끝까지다. 장부 창(`monthWindow`)과 지금에서 맞닿아 같은 회차가 두 쪽에 서지 않는다. 지난달이면 빈 창이다.
 */
export function beforeOpeningWindow(month: KstMonth, asOf: Temporal.Instant): AuctionLedgerWindow {
  const end = kstMonthStart(shiftKstMonth(month, 1));
  const start = kstMonthStart(month);
  return { openedFrom: Temporal.Instant.compare(start, asOf) >= 0 ? start : asOf, openedBefore: end };
}

/** 창은 고른 달이고 끝을 지금으로 자른다 — 아직 개찰하지 않은 회차(예정 개찰 시각만 있는 회차)는 결과가 없다. */
export function monthWindow(month: KstMonth, asOf: Temporal.Instant): AuctionLedgerWindow {
  const end = kstMonthStart(shiftKstMonth(month, 1));
  return { openedFrom: kstMonthStart(month), openedBefore: Temporal.Instant.compare(end, asOf) <= 0 ? end : asOf };
}

const isEmpty = (window: AuctionLedgerWindow) => Temporal.Instant.compare(window.openedFrom, window.openedBefore) >= 0;

/** 창을 그 KST 하루로 좁힌다. 하루가 창 밖이면 빈 창이다(`isEmpty`). */
function withinDay(window: AuctionLedgerWindow, day: KstDate | null): AuctionLedgerWindow {
  if (day === null) return window;
  const start = kstDayStart(day);
  const end = kstDayAfter(day);
  return {
    openedFrom: Temporal.Instant.compare(start, window.openedFrom) > 0 ? start : window.openedFrom,
    openedBefore: Temporal.Instant.compare(end, window.openedBefore) < 0 ? end : window.openedBefore,
  };
}

interface SnapshotRead {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roundSummary: RoundSummaryBasis | null;
  readonly roster: readonly AuctionLedgerFactRecord[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
  readonly monthKeys: readonly LedgerMonthKeyRecord[];
  readonly passPeriods: readonly AccountPassPeriod[];
  /** 개찰 전 창의 확장 관측 회차다. 묻지 않았으면 null이다. */
  readonly upcoming: readonly ObservedLedgerRoundRecord[] | null;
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
    /** 다시 계산한 값의 재료다. 비운 채 `includeReplay`로 물으면 503이다(값을 없다고 말하지 않는다). */
    private readonly replay: AccountReplayValues = new AccountReplayValues(null),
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
    const day = query.day ?? null;
    const month = query.month ?? (day === null ? kstMonthOf(asOf) : kstMonthOf(kstDayStart(day)));
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, workspaceId, query, month, asOf));
    const all = candidatesOf(read).filter((candidate) => matchesSearch(candidate.facts, query.searchText));
    const summary = summaryOf(all);
    const ordered = all
      .filter((candidate) => query.ids === null || query.ids.includes(candidate.facts.auctionAttemptId))
      .filter((candidate) => query.result === null || candidate.result === query.result)
      .sort(newestFirst);
    const page = pageOf(ordered, query);
    const upcoming = read.upcoming === null
      ? null
      : observedCandidatesOf(read.upcoming, read.selected, new Set())
        .filter((candidate) => matchesSearch(candidate.facts, query.searchText))
        .sort(soonestFirst);
    const before = query.includeBeforeOpening ? upcoming?.slice(0, MY_AUCTION_LEDGER_BEFORE_OPENING_ROWS) ?? [] : [];
    const lookups = await this.lookups(page.rows, before, read.passPeriods, query.includeBeforePass);
    // 업체로 이어지지 않은 관측 줄은 물을 업체가 없어 `계산 전`이다.
    const replay = query.includeReplay === true
      ? await this.replay.read({ workspaceId, facts: page.rows.flatMap((row) => row.partyFact === null ? [] : [row.partyFact]) })
      : undefined;
    return {
      asOf,
      calculationVersion: splitCalculationVersion(AUCTION_LEDGER_CALCULATION_VERSION, replay?.splitRule ?? null),
      month,
      months: monthsOf(read, asOf),
      insidePass: insidePass(read.passPeriods, kstMonthStart(month)),
      businesses: read.selected.map((business) => ({ registeredBusinessId: business.registeredBusinessId, linked: business.supplierPartyId !== null })),
      summary,
      rows: page.rows.map((candidate) => {
        const row = rowOf(candidate, read.passPeriods, lookups.byParty, query.includeBeforePass);
        if (replay === undefined) return row;
        const { partyFact } = candidate;
        const value = partyFact === null ? undefined : replay.values.get(replayKey(partyFact.supplierPartyId, partyFact.auctionAttemptId));
        return { ...row, replay: value ?? REPLAY_NOT_COMPUTED };
      }),
      nextCursor: page.nextCursor,
      beforeOpening: upcoming === null || !query.includeBeforeOpening ? null : {
        total: upcoming.length,
        // 결과 말을 떼어 낸 장부 줄이다. 개찰 전 줄에는 결과가 없다.
        rows: before.map((candidate) => {
          const { result: _result, ...row } = rowOf(candidate, read.passPeriods, lookups.byParty);
          return row;
        }),
      },
      // 개표판은 결과 조건을 따르지 않는 그날 줄 전부다 — 결과 칩과 같은 `all`에서 센다.
      openingDay: upcoming === null || !query.includeOpeningDay ? "not-asked" : openingDayOf({ opened: all, upcoming, month, asOf }),
      roundSummary: read.roundSummary,
      learnedValueBuild: lookups.valueBuild,
      ...(replay === undefined ? {} : { replayBuild: replay.build }),
    };
  }

  private async readSnapshot(
    handle: TransactionHandle,
    workspaceId: bigint,
    query: MyAuctionLedgerQuery,
    month: KstMonth,
    asOf: Temporal.Instant,
  ): Promise<SnapshotRead> {
    const { businessIds } = query;
    // 소유 판정을 사실 조회보다 먼저 한다.
    const selected = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, businessIds);
    const passPeriods = await this.ledger.listPassPeriods(handle, workspaceId);
    const roundSummary = await this.ledger.roundSummaryBasis(handle);
    const supplierPartyIds = partiesOf(selected);
    const registeredBusinessIds = selected.map((business) => business.registeredBusinessId);
    // 개찰 전 줄은 첫 쪽에만 싣는다. 쪽 키·다시 읽기 요청까지 실으면 쪽마다 같은 줄을 다시 읽는다.
    // 개표판의 오늘도 개찰 전 줄을 쓰므로 둘 중 하나만 물어도 읽는다. 무엇을 실을지는 `read`가 가른다.
    const wantsUpcoming = (query.includeBeforeOpening || query.includeOpeningDay) && query.cursor === null && query.ids === null;
    const empty = { selected, roundSummary, roster: [], observed: [], monthKeys: [], passPeriods, upcoming: wantsUpcoming ? [] : null };
    if (roundSummary === null || selected.length === 0) return empty;
    const throughMonth = kstMonthOf(asOf);
    const monthKeys = await this.reader.listMonthKeys(handle, {
      ...monthWindow(shiftKstMonth(throughMonth, 1 - MY_AUCTION_LEDGER_CHIP_MONTHS), asOf),
      openedBefore: monthWindow(throughMonth, asOf).openedBefore,
      supplierPartyIds,
      registeredBusinessIds,
    });
    const ahead = withinDay(beforeOpeningWindow(month, asOf), query.day ?? null);
    // 개찰 전 회차는 명단이 없어 확장 관측에서만 온다 — 넣은 금액을 관측한 회차만 넣은 공고다.
    const upcoming = !wantsUpcoming ? null : isEmpty(ahead) ? [] : await this.reader.findObservedRounds(handle, { ...ahead, registeredBusinessIds });
    const window = withinDay(monthWindow(month, asOf), query.day ?? null);
    if (isEmpty(window)) return { ...empty, monthKeys, upcoming };
    const roster = await this.reader.findRosterFacts(handle, { ...window, supplierPartyIds });
    const observed = await this.reader.findObservedRounds(handle, { ...window, registeredBusinessIds });
    return { selected, roundSummary, roster, observed, monthKeys, passPeriods, upcoming };
  }

  /**
   * 학습 값은 쪽 줄 중 하한율 90이고 이용권 안인 회차만 묻는다 — 장부 한 달 전체가 아니라 보일 줄만이다. 이용권 전 값을 물었으면 지난 줄의
   * 이용권 밖 회차도 묻는다. 개찰 전 줄은 이용권 밖이면 묻지 않는다 — 앞으로 넣을 값을 이용권 없이 내보내지 않는다. 값 읽기가 실패하면
   * 503이다. "계산 안 됨"으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
   */
  private async lookups(
    rows: readonly Candidate[],
    upcoming: readonly Candidate[],
    passPeriods: readonly AccountPassPeriod[],
    withBeforePass: boolean,
  ): Promise<{
    readonly byParty: ReadonlyMap<bigint, ReadonlyMap<bigint, LearnedPickLookup>>;
    readonly valueBuild: MyAuctionLedgerRecord["learnedValueBuild"];
  }> {
    const wanted = new Map<bigint, Set<bigint>>();
    const asked = [...rows.map((row) => ({ row, past: true })), ...upcoming.map((row) => ({ row, past: false }))];
    for (const { row: { partyFact }, past } of asked) {
      if (partyFact === null || partyFact.floorRate !== LEARNED_PICK_FLOOR_RATE) continue;
      if (!insidePass(passPeriods, partyFact.openedAt) && !(past && withBeforePass)) continue;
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

