/**
 * @module 책임: 지어낸 투찰 결과 여러 해치를 메모리에서 내주는 port 묶음과, 그 위에 세운 결과 화면 use case 다섯(기간 집계·값 방식 집계·공고 목록·
 * 낙찰 업체 순위·홈)을 빌려준다(#1451).
 *
 * 같은 수를 넣으면 늘 같은 자료가 나온다(난수와 시계를 쓰지 않는다). 응답을 통째로 고정하는 시험과 큰 자료에서 서버가 멈추지 않는지 보는 시험이 같은
 * 자료를 쓴다. 하한율 셋, 유찰, 명단 없음, 낙찰 결정, 단독입찰, 업체로 이어지지 않은 사업장, 확장 관측 줄이 모두 들어 있다.
 */
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";

import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { RegisteredBusinessReader } from "../src/modules/account/application/registered-business-reader";
import type { AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "../src/modules/procurement/application/auction-ledger-reader";
import type { FirmReplayRecord, ReplayRoundRecord, ReplayValueReader } from "../src/modules/procurement/application/auction-ledger-replay";
import { GetMyHome } from "../src/modules/procurement/application/get-my-home";
import { GetMyResultPeriods } from "../src/modules/procurement/application/get-my-result-periods";
import { GetMyValueMethodWins } from "../src/modules/procurement/application/get-my-value-method-wins";
import { GetMyWinnerRanking } from "../src/modules/procurement/application/get-my-winner-ranking";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "../src/modules/procurement/application/my-auction-ledger-reader";
import type { MyHomeReader } from "../src/modules/procurement/application/my-home-reader";
import { MyResultTallyReader } from "../src/modules/procurement/application/my-result-tallies";
import type { SelectableValueModel } from "../src/modules/procurement/domain/value-model-selection";
import { ListMyResultAuctions } from "../src/modules/procurement/result-auctions/application/list-my-result-auctions";
import { AccountReplayValues } from "../src/modules/procurement/shared/value-split/application/account-replay-values";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";

export const SYNTHETIC_WORKSPACE = 4n;
export const SYNTHETIC_PRINCIPAL = 70n;
/** 2026-12-20 12:30 KST다. */
export const SYNTHETIC_NOW = Temporal.Instant.from("2026-12-20T03:30:00Z");
/** 업체로 이어진 사업장 수다. 하나 더 있는 사업장은 업체를 찾지 못한 것이다. */
export const SYNTHETIC_FIRMS = 10;

const FIRST_OPENING = Temporal.Instant.from("2017-12-01T01:00:00Z").epochMilliseconds;
const LAST_OPENING = Temporal.Instant.from("2026-12-20T02:00:00Z").epochMilliseconds;
/** 재생 값은 최근 13달에만 있다. */
const REPLAY_FROM = Temporal.Instant.from("2025-11-30T15:00:00Z").epochMilliseconds;
const FIRST_AUCTION = 1_000_000n;
const FIRST_PARTY = 7_001n;
const RATES = [bidRate(canonicalDecimal("90.000", 3)), bidRate(canonicalDecimal("90.000", 3)), bidRate(canonicalDecimal("90.000", 3)), bidRate(canonicalDecimal("88.000", 3)), null];
const MODELS: readonly SelectableValueModel[] = ["k2", "b0", "v6"];

const partyOf = (index: number): bigint => FIRST_PARTY + BigInt(index % SYNTHETIC_FIRMS);
const rate = (thousandths: number) => observedBidRate((thousandths / 1000).toFixed(3));

/** 공고 하나다. 이어지는 수를 서로소로 곱해 칸마다 다른 갈래가 고르게 섞인다. */
function roundOf(index: number, auctions: number): Omit<AuctionLedgerFactRecord, "supplierPartyId" | "ownBidCount" | "ownLowestRate" | "ownLowestAmount" | "ownLowestValidRate"> {
  const id = FIRST_AUCTION + BigInt(index);
  const floorRate = RATES[index % RATES.length]!;
  const failed = index % 23 === 0;
  const decided = !failed && index % 3 === 0;
  const lowest = failed || floorRate === null ? null : Number(floorRate) * 1000 + (index * 37) % 400;
  const winner = BigInt(8_000 + (index * index) % 700);
  const winnerParty = index % 11 === 0 ? partyOf(index) : winner;
  return {
    auctionAttemptId: id,
    openedAt: Temporal.Instant.fromEpochMilliseconds(FIRST_OPENING + Math.floor(((LAST_OPENING - FIRST_OPENING) * index) / auctions)),
    organizationId: BigInt(41 + index % 900),
    organizationLabel: index % 97 === 0 ? null : `합성 기관 ${index % 900}`,
    displayBidNo: `S${id}-0`,
    title: `합성 공고 ${index}`,
    baseAmount: krw(canonicalDecimal(`${1_000_000 + (index * 7919) % 90_000_000}.00`, 2)),
    plannedAmount: index % 13 === 0 ? null : krw(canonicalDecimal(`${990_000 + (index * 7907) % 90_000_000}.00`, 2)),
    floorRate,
    rosterObserved: index % 41 !== 0,
    bidderCount: 3 + index % 60,
    lowestValidRate: lowest === null ? null : rate(lowest),
    lowestValidAmount: null,
    validSupplierCount: failed ? 0 : 1 + index % 4,
    soloBid: ([null, "allowed", "not-allowed"] as const)[index % 3]!,
    awardDecision: decided ? { supplierPartyId: winnerParty, awardedRate: rate((lowest ?? 90_000) + 5), awardedAmount: null } : null,
    winnerParty: failed ? null : { supplierPartyId: winnerParty, label: `합성 업체 ${winnerParty}` },
    itemLabel: index % 7 === 0 ? null : ["육류", "농산물", "가공식품"][index % 3]!,
  };
}

function rosterOf(auctions: number): AuctionLedgerFactRecord[] {
  const rows: AuctionLedgerFactRecord[] = [];
  for (let index = 0; index < auctions; index += 1) {
    const round = roundOf(index, auctions);
    // 공고마다 사업장 1~4곳이 넣었다. 3을 곱해 건너뛰면 같은 사업장이 겹치지 않는다.
    for (let turn = 0; turn < 1 + index % 4; turn += 1) {
      const floor = round.floorRate === null ? 90_000 : Number(round.floorRate) * 1000;
      const own = floor - 300 + (index * 53 + turn * 211) % 1_200;
      const lowest = round.lowestValidRate === null ? null : Math.round(Number(round.lowestValidRate) * 1000);
      const wins = turn === 0 && index % 17 === 0 && lowest !== null;
      const shown = wins ? lowest : lowest !== null && own >= floor ? Math.max(own, lowest + 1) : own;
      rows.push({
        ...round,
        supplierPartyId: partyOf(index + turn * 3),
        ownBidCount: 1,
        ownLowestRate: rate(shown),
        ownLowestAmount: null,
        ownLowestValidRate: round.floorRate !== null && shown >= floor && lowest !== null ? rate(shown) : null,
      });
    }
  }
  return rows;
}

function replayOf(roster: readonly AuctionLedgerFactRecord[]): ReplayValueReader {
  const byParty = new Map<bigint, FirmReplayRecord & { readonly rounds: Map<bigint, Map<SelectableValueModel, ReplayRoundRecord>> }>();
  for (const fact of roster) {
    if (fact.openedAt.epochMilliseconds < REPLAY_FROM) continue;
    const seed = Number(fact.auctionAttemptId + fact.supplierPartyId);
    // K2 줄이 빠진 공고, 셋이 다 빠진 공고도 둔다.
    const models = MODELS.filter((_, position) => seed % 19 !== 0 && !(position === 0 && seed % 5 === 0));
    if (models.length === 0) continue;
    const firm = byParty.get(fact.supplierPartyId) ?? { months: [], rounds: new Map() };
    firm.rounds.set(fact.auctionAttemptId, new Map(models.map((modelId, position) =>
      [modelId, { modelId, multipleTenThousandths: 9_950 + (seed * 13 + position * 7) % 120, won: (seed + position) % 9 === 0, inSample: seed % 4 === 0 }])));
    byParty.set(fact.supplierPartyId, firm);
  }
  return {
    read: async (input) => ({
      build: { buildId: 7_001n, computedAt: Temporal.Instant.from("2026-12-18T00:00:00Z") },
      byParty: new Map([...byParty].filter(([party]) => input.supplierPartyIds.includes(party))),
    }),
  };
}

const businesses = (): readonly RegisteredBusinessRecord[] => Array.from({ length: SYNTHETIC_FIRMS + 1 }, (_, index) => ({
  registeredBusinessId: BigInt(3 + index),
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: index === SYNTHETIC_FIRMS ? { kind: "unobserved" } : { kind: "linked", supplierPartyId: partyOf(index) },
  location: null,
}));

/** 확장이 본 공고다. 명단에 이미 있는 사업장, 명단에 없는 사업장, 업체를 찾지 못한 사업장을 섞는다. */
function observedOf(roster: readonly AuctionLedgerFactRecord[]): ObservedLedgerRoundRecord[] {
  return roster.slice(-60).filter((_, index) => index % 3 === 0).map((fact, index) => {
    const { supplierPartyId: _party, ...round } = fact;
    return { registeredBusinessId: BigInt(3 + (index * 5) % (SYNTHETIC_FIRMS + 1)), round: { ...round, ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null } };
  });
}

/** 공고 `auctions`건의 자료를 만든다. 줄(공고 × 사업장)은 그 두 배 반쯤이다. */
export function syntheticResults(auctions: number) {
  const roster = rosterOf(auctions);
  const observed = observedOf(roster);
  const inside = (openedAt: Temporal.Instant, window: AuctionLedgerWindow) => {
    const at = openedAt.epochMilliseconds;
    return at >= window.openedFrom.epochMilliseconds && at < window.openedBefore.epochMilliseconds;
  };
  const rosterIn = (input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds?: readonly bigint[] }) => {
    const wanted = input.auctionAttemptIds === undefined ? null : new Set(input.auctionAttemptIds);
    return roster.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inside(row.openedAt, input) && (wanted === null || wanted.has(row.auctionAttemptId)));
  };
  const registered: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => businesses() };
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => rosterIn(input),
    findObservedRounds: async (_snapshot, input) => observed.filter(({ registeredBusinessId, round }) => input.registeredBusinessIds.includes(registeredBusinessId)
      && inside(round.openedAt, input) && (input.auctionAttemptIds === undefined || input.auctionAttemptIds.includes(round.auctionAttemptId))),
    listMonthKeys: async () => [],
  };
  const homeRows: MyHomeReader = {
    findRosterFacts: async (_snapshot, input) => rosterIn(input).map((row) => ({
      ...row, itemLabel: row.itemLabel ?? null, winner: row.winnerParty ?? null, rosterSize: row.bidderCount, ownRank: 2, resultVisibleAt: null,
    })),
    findTopSido: async () => null,
    findClosings: async () => new Map(),
  };
  /** 결과 사실을 읽은 줄 수다. 공고 몇 개만 다시 읽을 때 구간 전체를 읽지 않는지 본다. */
  const read = { resultFacts: 0 };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const clock = fixedClock(SYNTHETIC_NOW);
  const replay = new AccountReplayValues(replayOf(roster));
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, {
    findRosterResultFacts: async (_snapshot, input) => {
      const rows = rosterIn(input);
      read.resultFacts += rows.length;
      return input.withWinner === true ? rows.map((row) => ({ ...row, winnerPartyId: row.winnerParty?.supplierPartyId ?? null })) : rows;
    },
  }, replay);
  const labels = {
    findLabels: async (_snapshot: unknown, ids: readonly bigint[]) => {
      const wanted = new Set(ids);
      return new Map(roster.filter((row) => wanted.has(row.auctionAttemptId)).map((row) => [row.auctionAttemptId, {
        organizationLabel: row.organizationLabel, title: row.title, displayBidNo: row.displayBidNo, itemLabel: row.itemLabel ?? null,
      }]));
    },
  };
  return {
    rows: roster.length,
    read,
    auctionIds: roster.map((row) => row.auctionAttemptId),
    periods: new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock),
    methodWins: new GetMyValueMethodWins(snapshot, tallies, ledgerRows, clock),
    auctions: new ListMyResultAuctions(snapshot, tallies, ledgerRows, labels, clock),
    // 이름이 없는 업체와 이름이 같은 업체를 함께 둔다. 같은 낙찰 수 안의 순서가 이름과 id로 갈린다.
    ranking: new GetMyWinnerRanking(snapshot, tallies, registered, ledgerRows, {
      findLabels: async (_snapshot, ids) => new Map(ids.map((id) => [id, id % 29n === 0n ? null : `합성 업체 ${id % 350n}`])),
    }, clock),
    home: new GetMyHome(snapshot, tallies, registered, ledger, homeRows, ledgerRows, replay, { readCursor: async () => null }, {
      read: async () => ({ businesses: businesses().map((each) => ({ registeredBusinessId: each.registeredBusinessId, firstEatObservedAt: null })), passes: [] }),
    }, clock),
  };
}
