import { describe, expect, test } from "bun:test";

import { toMyAuctionBidValuesResponse } from "../presentation/http/auction-detail.presenter";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";

import { amountAccessGate, type AmountAccessGate } from "../../../../fixtures/amount-access.fixture";
import { area, auction, learnedValues, linked, principal, rounds } from "../../../../fixtures/get-my-bid-board.fixture";
import { accountLearnedFirm } from "../../../../fixtures/learned-firm.fixture";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { GetMyAuctionBidValues } from "./auction-bid-values";
import { EMPTY_ITEM_HISTORY } from "./bid-board-item-history-reader";
import { NO_BID_DISPLAY_LEDGER, type BidDisplayLedger } from "./bid-display-ledger";
import type { BusinessAreaRecord } from "./business-area-reader";
import { DecideLearnedPick } from "./decide-learned-pick";
import { DecideMarketPick } from "./decide-market-pick";
import type { OpenAuctionRecord } from "./open-auction-reader";
import { marketRoundsOf, learnedReaderOf } from "../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../fixtures/value-reads.fixture";
import type { AccountValueGate } from "../shared/value-split/application/account-value-gate";
import { unsplitAccountValues } from "../../../../fixtures/account-values.fixture";
import { listOf, MemoryTicketStore, profileOf, ticketAccountValues } from "../../../../fixtures/ticket-values.fixture";

const GIMHAE = area(15653n, "경남/김해시");
const YANGSAN = area(15660n, "경남/양산시");

const unobserved = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId),
  supplier: { kind: "unobserved" },
});

function subject(options: {
  readonly auctions: readonly OpenAuctionRecord[];
  readonly businesses: readonly RegisteredBusinessRecord[];
  readonly areas: readonly BusinessAreaRecord[];
  readonly access?: AmountAccessGate;
  readonly ledger?: BidDisplayLedger;
  readonly accountValues?: AccountValueGate;
}) {
  const clock = fixedClock(Temporal.Instant.from("2026-10-12T14:50:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses: RegisteredBusinessReader = { find: async () => ({ kind: "not-found" }), list: async () => options.businesses };
  const decide = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: async () => rounds }), clock, valueReads());
  const learned = new DecideLearnedPick(
    snapshot,
    accountLearnedFirm({ businesses: options.businesses }),
    learnedReaderOf({ read: async () => learnedValues }),
    decide,
    valueReads(),
  );
  return new GetMyAuctionBidValues(
    {
      listOpen: async (query) => {
        const found = options.auctions.filter((candidate) => query.auctionAttemptIds?.includes(candidate.auctionAttemptId) ?? true);
        return {
          kind: "page",
          page: {
            auctions: found,
            nextCursor: null,
            sampleCount: found.length,
            eligibilityMatchedCount: found.length,
            eligibilityUnobservedCount: 0,
            snapshotLineage: null,
            orgSummaryLineage: null,
          },
        };
      },
    },
    learned,
    options.access ?? amountAccessGate(),
    { read: async () => options.areas },
    { read: async () => EMPTY_ITEM_HISTORY },
    options.ledger ?? NO_BID_DISPLAY_LEDGER,
    clock,
    options.accountValues ?? unsplitAccountValues(),
  );
}

const run = (target: GetMyAuctionBidValues, auctionAttemptId = 1n) =>
  new EffectRunner().run(target.execute({ principal, auctionAttemptId }));

/** 계정당 사업장 10곳(feedback: 시안·기획은 10곳 이상)이다. 칸 종류마다 하나 이상이 들도록 고른다. */
const TEN = [101n, 102n, 103n, 104n, 105n, 106n, 107n, 108n, 109n, 110n];
const tenBusinesses = TEN.map((id) => id === 105n ? unobserved(id) : linked(id));
const tenAreas: BusinessAreaRecord[] = TEN.map((id) => {
  if (id === 103n) return { registeredBusinessId: id, source: "unset", areas: [] };
  if (id === 104n) return { registeredBusinessId: id, source: "operator", areas: [YANGSAN] };
  return { registeredBusinessId: id, source: "past-bids", areas: [GIMHAE] };
});
const gimhaeAuction = (overrides: Partial<OpenAuctionRecord> = {}) =>
  auction({ auctionAttemptId: 1n, eligibilityAreas: [GIMHAE], ...overrides });

function kinds(record: Awaited<ReturnType<typeof run>>) {
  if (record.state !== "open") throw new Error("열린 공고여야 한다");
  return record.cells.map((entry) => [
    entry.registeredBusinessId,
    entry.cell.kind === "value" ? `${entry.cell.value.method}${entry.cell.nationalReason === null ? "" : `:${entry.cell.nationalReason.kind}`}` : entry.cell.kind === "not-receiving" ? `${entry.cell.kind}:${entry.cell.reason}` : entry.cell.kind,
  ]);
}

describe("공고 상세 사업장별 값 칸(getMyAuctionBidValues, #931)", () => {
  test("사업장 10곳이 학습 값·지역 미정·지역 밖·업체 미연결 전국 값을 넣을 공고와 같은 순서 규칙으로 한 칸씩 받는다", async () => {
    const record = await run(subject({ auctions: [gimhaeAuction()], businesses: tenBusinesses, areas: tenAreas }));
    expect(kinds(record)).toEqual([
      [101n, "learned"],
      [102n, "learned"],
      [103n, "not-receiving:area-unset"],
      [104n, "out-of-area"],
      [105n, "national-rule:few-bids"],
      [106n, "learned"],
      [107n, "learned"],
      [108n, "learned"],
      [109n, "learned"],
      [110n, "learned"],
    ]);
    if (record.state !== "open") throw new Error("열린 공고여야 한다");
    expect(record.computedAt).toEqual(learnedValues.valueBuild!.computedAt);
  });

  test("하한 88% 공고는 받는 사업장 모두 값을 드리지 않는다(not-offered)", async () => {
    const record = await run(subject({
      auctions: [gimhaeAuction({ floorRate: bidRate(canonicalDecimal("88.000", 3)) })],
      businesses: tenBusinesses,
      areas: tenAreas,
    }));
    const offered = kinds(record).filter(([, kind]) => kind !== "not-receiving:area-unset" && kind !== "out-of-area");
    expect(offered.map(([, kind]) => kind)).toEqual(Array.from({ length: 8 }, () => "not-offered"));
  });

  test("이용권이 없는 계정은 값 칸이 모두 이용권 없음이고 장부에 아무것도 남기지 않는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    const record = await run(subject({
      auctions: [gimhaeAuction()],
      businesses: [linked(101n), linked(102n)],
      areas: [
        { registeredBusinessId: 101n, source: "past-bids", areas: [GIMHAE] },
        { registeredBusinessId: 102n, source: "past-bids", areas: [GIMHAE] },
      ],
      access: amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) }),
      ledger: { record: async (input) => { recorded.push(input); } },
    }));
    expect(kinds(record)).toEqual([[101n, "no-pass"], [102n, "no-pass"]]);
    expect(recorded.flatMap((input) => input.entries)).toEqual([]);
  });

  test("값 비전송(#1150): 이용권이 없으면 공고 상세 응답(모델별 값 포함) 어디에도 앞으로 넣을 값(%·원)이 없다", async () => {
    const input = {
      auctions: [gimhaeAuction()],
      businesses: [linked(101n), linked(102n)],
      areas: [
        { registeredBusinessId: 101n, source: "past-bids" as const, areas: [GIMHAE] },
        { registeredBusinessId: 102n, source: "past-bids" as const, areas: [GIMHAE] },
      ],
    };
    const valued = await run(subject(input));
    if (valued.state !== "open") throw new Error("열린 공고여야 한다");
    const leaks = valued.cells.flatMap((entry) =>
      entry.cell.kind === "value" ? [entry.cell.value.position.amount.amount, entry.cell.value.position.baseRelativeRate] : []);
    expect(leaks.length).toBeGreaterThan(0);
    const hidden = await run(subject({ ...input, access: amountAccessGate({ withheld: new Map([[1n, "no-seat"]]) }) }));
    const text = JSON.stringify(toMyAuctionBidValuesResponse(hidden, false));
    for (const leak of leaks) expect(text.includes(leak)).toBe(false);
  });

  test("보인 학습 값은 넣을 공고와 같은 화면 장부에 사업장 업체마다 남는다", async () => {
    const recorded: Parameters<BidDisplayLedger["record"]>[0][] = [];
    await run(subject({
      auctions: [gimhaeAuction()],
      businesses: [linked(101n), linked(102n)],
      areas: [
        { registeredBusinessId: 101n, source: "past-bids", areas: [GIMHAE] },
        { registeredBusinessId: 102n, source: "past-bids", areas: [GIMHAE] },
      ],
      ledger: { record: async (input) => { recorded.push(input); } },
    }));
    expect(recorded[0]!.entries.map((entry) => [entry.auctionAttemptId, entry.method, entry.supplierPartyId]))
      .toEqual([[1n, "learned", 101n], [1n, "learned", 102n]]);
  });

  test("번호표를 켜면 계산 시각은 활성 값 build가 아니라 그 목록을 실제로 계산한 build의 것이다(ADR 0148)", async () => {
    const computedAt = Temporal.Instant.from("2026-10-11T04:10:00Z");
    const store = new MemoryTicketStore([profileOf([{ id: 101n, number: linked(101n).businessNumber, firm: 101n }])]);
    store.lists.set(101n, listOf(101n, 9940, { computedAt }));
    const record = await run(subject({
      auctions: [gimhaeAuction()], businesses: [linked(101n)], areas: tenAreas.slice(0, 1), accountValues: ticketAccountValues(store),
    }));
    if (record.state !== "open") throw new Error("열린 공고여야 한다");
    expect(kinds(record)).toEqual([[101n, "learned"]]);
    // Temporal 값은 `toEqual`로 견주면 늘 같다고 나와 글자로 견준다.
    expect(record.computedAt?.toString()).toBe(computedAt.toString());
  });

  test("열린 공고 목록에 없는 공고(마감 뒤·없는 id)는 값을 내지 않고 열리지 않음으로 답한다", async () => {
    const record = await run(subject({ auctions: [gimhaeAuction()], businesses: tenBusinesses, areas: tenAreas }), 999n);
    expect(record).toEqual({ state: "not-open" });
  });
});
