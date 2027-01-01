import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { AuctionRecord } from "../../application/auction-reader";
import type { BidDisplayEntry, BidDisplayLedger } from "../../application/bid-display-ledger";
import type { BusinessValueRecord } from "../../application/decide-business-value";
import type { OpenAuctionReader, OpenAuctionRecord } from "../../application/open-auction-reader";
import type { NoticeValueCellRecord } from "../../shared/notice-value/application/notice-value-cells";
import type { NoticeValueRowsInput } from "../../shared/notice-value/application/notice-value-rows";
import type { ReceivedValue } from "../../shared/value-split/application/received-values";
import type { BeforeOpeningFactReader, ServedValueRecord } from "./before-opening-fact-reader";
import { DecideBeforeOpeningValues } from "./before-opening-values";

const AUCTION = 9101n;
const CLOSES_AT = Temporal.Instant.from("2026-11-30T15:00:00Z");
const BASE = krw(canonicalDecimal("1000000.00", 2));
const rate = (text: string) => baseRelativeBidRate(canonicalDecimal(text, 4));

const auction = {
  auctionId: AUCTION,
  deadlineAt: CLOSES_AT,
  baseAmount: BASE,
  terms: { floorRate: bidRate(canonicalDecimal("90.000", 3)), awardMethod: null },
  participation: {
    latest: { bidCount: 12, observedAt: Temporal.Instant.from("2026-11-30T14:00:00Z") },
    dayEarlier: null,
  },
} as unknown as AuctionRecord;

/** 사업장 셋이다. 1·2는 업체로 이어졌고 3은 이어지지 않았다. */
const BUSINESSES: readonly { readonly registeredBusinessId: bigint; readonly supplierPartyId: bigint | null }[] = [
  { registeredBusinessId: 1n, supplierPartyId: 7701n },
  { registeredBusinessId: 2n, supplierPartyId: 7702n },
  { registeredBusinessId: 3n, supplierPartyId: null },
];

function valueCell(method: "learned" | "segment-pick" | "national-rule", text: string): NoticeValueCellRecord {
  const position = { amount: krw(canonicalDecimal("881234.00", 2)), baseRelativeRate: rate(text) };
  const value = { kind: "value", method, position, source: { kind: "rule" } } as unknown as BusinessValueRecord & { readonly kind: "value" };
  return { kind: "value", value, nationalReason: method === "national-rule" ? { kind: "few-bids", bidCount: 3 } : null } as NoticeValueCellRecord;
}

/** 사업장이 받은 번호의 칸이다. */
function assignedCell(method: Parameters<typeof valueCell>[0], text: string): NoticeValueCellRecord {
  const cell = valueCell(method, text) as Extract<NoticeValueCellRecord, { kind: "value" }>;
  return { ...cell, value: { ...cell.value, source: { kind: "assigned", entry: null } } } as NoticeValueCellRecord;
}

function ticketOfCell(cell: NoticeValueCellRecord | undefined): ReceivedValue | undefined {
  return cell?.kind === "value" && cell.value.source.kind === "assigned"
    ? { method: cell.value.method as ReceivedValue["method"], baseRelativeRate: cell.value.position.baseRelativeRate }
    : undefined;
}

function harness(options: {
  readonly now: string;
  readonly open?: boolean;
  readonly served?: readonly ServedValueRecord[];
  readonly deadlineAt?: Temporal.Instant | null;
  /** 마감 시각 기준으로 고를 때 사업장마다 나올 칸이다. 적지 않은 사업장은 1 학습·2 구간·3 전국 규칙이다. */
  readonly cells?: Readonly<Record<string, NoticeValueCellRecord>>;
  /** 사업장이 받은 번호다. 적지 않으면 `cells`에서 번호의 칸인 사업장이 그 값을 받았다. */
  readonly tickets?: Readonly<Record<string, ReceivedValue>>;
  /** 화면이 묻는 사업장이다. 적지 않으면 셋 다 묻는다. */
  readonly asked?: typeof BUSINESSES;
}) {
  const participationAsks: Temporal.Instant[] = [];
  const computeCalls: NoticeValueRowsInput[] = [];
  const recorded: (readonly BidDisplayEntry[])[] = [];
  const ledgerEntry = { auctionAttemptId: AUCTION } as unknown as BidDisplayEntry;
  const rows = {
    compute: async (input: NoticeValueRowsInput) => {
      computeCalls.push(input);
      const defaults: Readonly<Record<string, NoticeValueCellRecord>> = {
        "1": valueCell("learned", "88.1234"),
        "2": valueCell("segment-pick", "88.2000"),
        "3": valueCell("national-rule", "88.0500"),
      };
      return {
        rows: [{
          auctionAttemptId: AUCTION,
          national: { kind: "not-computed" as const },
          businesses: (input.businessIds ?? []).map((id) => ({ registeredBusinessId: id, cell: { ...defaults, ...options.cells }[id.toString()]! })),
          summary: { kind: "none" as const, reason: "not-computed" as const },
        }],
        businesses: [],
        ledgerEntries: [ledgerEntry],
      };
    },
  };
  const openAuctions = {
    listOpen: async () => ({
      kind: "page" as const,
      page: {
        auctions: options.open === true
          ? [{ auctionAttemptId: AUCTION, baseAmount: BASE, floorRate: auction.terms!.floorRate, bidCount: 10, observedAt: Temporal.Instant.from(options.now), closesAt: CLOSES_AT } as unknown as OpenAuctionRecord]
          : [],
        snapshotLineage: null,
      },
    }),
  } as unknown as OpenAuctionReader;
  const facts: BeforeOpeningFactReader = {
    servedBefore: async () => options.served ?? [],
    submittedAmounts: async () => new Map([[2n, krw(canonicalDecimal("881000.00", 2))]]),
    participationBefore: async (input) => {
      participationAsks.push(input.before);
      return { bidCount: 12, observedAt: Temporal.Instant.from("2026-11-30T14:00:00Z") };
    },
  };
  const ledger: BidDisplayLedger = { record: async (input) => { recorded.push(input.entries); } };
  const ticketFor = (id: bigint) => options.tickets === undefined ? ticketOfCell(options.cells?.[id.toString()]) : options.tickets[id.toString()];
  const subject = new DecideBeforeOpeningValues(openAuctions, rows, facts, ledger, {
    read: async () => ({ of: ticketFor, all: [1n, 2n, 3n].flatMap((id) => ticketFor(id) ?? []) }),
  });
  const input = {
    workspaceId: 11n,
    auction: {
      ...auction,
      ...(options.deadlineAt === undefined ? {} : { deadlineAt: options.deadlineAt }),
    } as AuctionRecord,
    businesses: options.asked ?? BUSINESSES,
  };
  const read = async () => (await subject.decide({ ...input, asOf: Temporal.Instant.from(options.now) })).rows;
  /** 명단이 나온 뒤에 묻는 받은 값이다. 사업장마다 `판 %`로 줄인다. */
  const served = async () => new Map([...await subject.servedBeforeClose(input)].map(([id, record]) => [id, `${record.methodVersion} ${record.baseRelativeRate}`]));
  return { read, served, computeCalls, recorded, participationAsks };
}

describe("공고 상세 개찰 전 칸의 사업장별 값(#1245 D2)", () => {
  test("마감 전에는 넣을 공고와 같은 열린 공고 줄로 지금 고르고 화면 장부에 남긴다", async () => {
    const { read, computeCalls, recorded } = harness({ now: "2026-11-30T10:00:00Z", open: true });
    const rows = await read();
    expect(computeCalls).toHaveLength(1);
    // 이 칸은 공고 전체의 전국 값을 따로 보이지 않아 그 값을 장부에 남기지 않는다(사업장 칸이 물러선 전국 값은 남는다).
    expect(computeCalls[0]).toMatchObject({ month: "2026-11", businessIds: [1n, 2n, 3n], includeValueModels: false, shownNational: false });
    expect(computeCalls[0]?.auctions[0]?.participation?.bidCount).toBe(10);
    expect(recorded).toHaveLength(1);
    expect(rows.map((row) => row.eatbid.kind === "value" ? [row.eatbid.modelId, row.eatbid.basis] : row.eatbid.kind)).toEqual([
      ["k2", "live"], ["v6", "live"], ["national", "live"],
    ]);
    const national = rows[2]?.eatbid;
    expect(national?.kind === "value" && national.nationalReason).toEqual({ kind: "few-bids", bidCount: 3 });
  });

  test("넣은 금액은 확장이 본 마지막 금액을 기초금액 대비 %와 함께 싣고, 본 적 없는 사업장은 null이다", async () => {
    const rows = await harness({ now: "2026-11-30T10:00:00Z", open: true }).read();
    expect(rows.map((row) => row.bid === null ? null : `${row.bid.rate} ${row.bid.amount.amount}`)).toEqual([null, "88.1000 881000.00", null]);
  });

  test("마감 뒤에는 배정한 값이 없으면 장부의 업체 줄이 먼저고, 업체 없는 사업장의 전국 값은 계정에 보인 전국 줄로 낸다", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: 7702n, method: "market-pick", methodVersion: "market-pick-1", baseRelativeRate: rate("88.3000"), lastServedAt: Temporal.Instant.from("2026-11-30T09:00:00Z") },
      { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const { read, computeCalls, recorded } = harness({ now: "2026-12-01T01:00:00Z", served });
    const rows = await read();
    // 1은 업체 줄이 없어 마감 시각 기준으로 고르고 자기 값(K2)이 나왔다. 2는 업체 맞춤 줄, 3은 업체가 없어 전국 값이고 전국 줄의 금액을 쓴다.
    expect(rows.map((row) => row.eatbid.kind === "value" ? `${row.eatbid.modelId} ${row.eatbid.basis} ${row.eatbid.position.amount.amount}` : row.eatbid.kind)).toEqual([
      "k2 at-close 881234.00",
      "b0 served-before-close 883000.00",
      "national served-before-close 880500.00",
    ]);
    // 배정한 값이 있는지 알려면 장부 줄이 있는 사업장도 함께 묻는다.
    expect(computeCalls.map((call) => call.businessIds)).toEqual([[1n, 2n, 3n]]);
    expect(recorded).toHaveLength(0);
  });

  test("계정 장부에 전국 줄만 있으면 K2 사업장은 마감 시각 기준 자기 값, 기록 적은 사업장과 업체 없는 사업장은 전국 줄이다", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    // 2는 기록이 적어 마감 시각 기준으로도 전국 규칙으로 물러선다(참여 3곳). 그 까닭은 장부 값에 붙는다.
    const cells = { "1": valueCell("learned", "88.1234"), "2": valueCell("national-rule", "88.0700") };
    const { read, computeCalls } = harness({ now: "2026-12-01T01:00:00Z", served, cells });
    const rows = await read();
    expect(rows.map((row) => row.eatbid.kind === "value" ? `${row.eatbid.modelId} ${row.eatbid.basis} ${row.eatbid.position.baseRelativeRate}` : row.eatbid.kind)).toEqual([
      "k2 at-close 88.1234",
      "national served-before-close 88.0500",
      "national served-before-close 88.0500",
    ]);
    const second = rows[1]?.eatbid;
    expect(second?.kind === "value" && second.nationalReason).toEqual({ kind: "few-bids", bidCount: 3 });
    expect(computeCalls.map((call) => call.businessIds)).toEqual([[1n, 2n, 3n]]);
  });

  test("배정해 기록한 값은 계정 장부의 전국 줄보다 앞서고, 배정하지 않은 전국 값은 앞서지 않는다(#1347)", async () => {
    // 1의 번호를 봤으므로 이 계정이 연 공고다.
    const served: ServedValueRecord[] = [
      { supplierPartyId: 7701n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.1000"), lastServedAt: Temporal.Instant.from("2026-11-30T09:00:00Z") },
      { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const cells = { 1: assignedCell("learned", "88.1000"), 2: valueCell("national-rule", "88.4400"), 3: assignedCell("national-rule", "88.5500") };
    const { read, computeCalls } = harness({ now: "2026-12-01T01:00:00Z", served, cells });
    const rows = await read();
    expect(rows.map((row) => row.eatbid.kind === "value" ? String(row.eatbid.position.baseRelativeRate) : row.eatbid.kind))
      .toEqual(["88.1000", "88.0500", "88.5500"]);
    expect(computeCalls[0]).toMatchObject({ purpose: { kind: "closed", opened: true }, businessIds: [1n, 2n, 3n] });
  });

  test("장부에 업체 줄이 있어도 배정해 기록한 값을 먼저 내고 배정한 값임을 알린다(#1416)", async () => {
    // 1은 열면서 배정한 값이 장부에도 남았다. 2는 번호를 주기 전에 본 값이라 배정 기록이 없다.
    const served: ServedValueRecord[] = [
      { supplierPartyId: 7701n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.5500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
      { supplierPartyId: 7702n, method: "segment-pick", methodVersion: "segment-pick-1", baseRelativeRate: rate("88.3000"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const cells: Record<string, NoticeValueCellRecord> = {
      "1": assignedCell("learned", "88.5500"), "2": valueCell("segment-pick", "88.2000"), "3": { kind: "not-computed", readFailed: true },
    };
    const shown = (await harness({ now: "2026-12-01T01:00:00Z", served, cells }).read()).map((row) =>
      row.eatbid.kind === "value" ? [String(row.eatbid.position.baseRelativeRate), row.eatbid.basis, row.eatbid.assigned === true] : row.eatbid.kind);
    expect(shown).toEqual([["88.5500", "served-before-close", true], ["88.3000", "served-before-close", false], "not-computed"]);
  });

  test("받은 번호가 있어도 이 계정에 보인 기록이 없으면 마감 전에 본 값이라고 하지 않는다(#1594)", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: 7702n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.6600"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const cells = { "1": assignedCell("learned", "88.5500"), "2": assignedCell("learned", "88.6600"), "3": assignedCell("national-rule", "88.0500") };
    const shownWith = async (seen: readonly ServedValueRecord[]) => (await harness({ now: "2026-12-01T01:00:00Z", served: seen, cells }).read()).map((row) =>
      row.eatbid.kind === "value" ? [String(row.eatbid.position.baseRelativeRate), row.eatbid.basis] : row.eatbid.kind);
    expect(await shownWith(served)).toEqual([["88.5500", "at-close"], ["88.6600", "served-before-close"], ["88.0500", "at-close"]]);
    // 전국 규칙의 장부 줄은 계정에 하나다.
    const national: ServedValueRecord = { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: served[0]!.lastServedAt };
    expect((await shownWith([national])).map((entry) => entry[1])).toEqual(["at-close", "at-close", "served-before-close"]);
  });

  test("받은 번호와 비율이 다른 줄만 봤으면 그 줄의 값이 본 값이고, 같은 비율을 본 적이 있으면 번호가 본 값이다(#1594)", async () => {
    const lastServedAt = Temporal.Instant.from("2026-11-30T08:00:00Z");
    const served = (supplierPartyId: bigint | null, text: string): ServedValueRecord =>
      ({ supplierPartyId, method: supplierPartyId === null ? "national-rule" : "learned", methodVersion: "test-1", baseRelativeRate: rate(text), lastServedAt });
    const cells = { "1": assignedCell("learned", "88.5500"), "2": assignedCell("national-rule", "88.0500"), "3": assignedCell("learned", "88.0700") };
    const shownWith = async (seen: readonly ServedValueRecord[]) => (await harness({ now: "2026-12-01T01:00:00Z", served: seen, cells }).read())
      .map((row) => row.eatbid.kind === "value" ? `${row.eatbid.position.baseRelativeRate} ${row.eatbid.basis}` : row.eatbid.kind);
    const third = { ...served(null, "88.0700"), method: "learned" as const };
    expect(await shownWith([served(7701n, "88.5600"), third]))
      .toEqual(["88.5600 served-before-close", "88.0500 at-close", "88.0700 served-before-close"]);
    expect(await shownWith([served(7701n, "88.5600"), served(null, "88.0700"), served(7701n, "88.5500"), served(null, "88.0500")]))
      .toEqual(["88.5500 served-before-close", "88.0500 served-before-close", "88.0700 at-close"]);
  });

  test("이 계정이 번호를 하나도 보지 않은 공고는 저장된 번호가 있어도 번호가 없는 공고와 똑같이 답한다. 그 번호는 다른 고객이 연 공고에만 있다(#1594)", async () => {
    const national: ServedValueRecord = {
      supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0700"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const own: ServedValueRecord = { ...national, supplierPartyId: 7701n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.5600") };
    const cells = { "1": valueCell("learned", "88.1234"), "2": valueCell("national-rule", "88.0500"), "3": valueCell("national-rule", "88.0500") };
    // 비율이 본 줄과 같아도 방식이 다르면 본 번호가 아니다.
    const tickets: Record<string, ReceivedValue> = {
      "1": { method: "learned", baseRelativeRate: rate("88.5500") }, "2": { method: "learned", baseRelativeRate: rate("88.0700") }, "3": { method: "national-rule", baseRelativeRate: rate("88.0900") },
    };
    for (const lines of [[], [national], [own], [own, national]]) {
      const [given, untouched] = [tickets, {}].map((of) => harness({ now: "2026-12-01T01:00:00Z", served: lines, cells, tickets: of })) as [ReturnType<typeof harness>, ReturnType<typeof harness>];
      expect(await given.read()).toEqual(await untouched.read());
      expect([...await given.served()]).toEqual([...await untouched.served()]);
      expect(given.computeCalls.map((call) => call.purpose)).toEqual(given.computeCalls.map(() => ({ kind: "closed", opened: false })));
    }
  });

  test("묻지 않은 형제의 번호를 봤어도 이 계정이 연 공고다. 물은 사업장은 그 공고의 번호대로 답한다(#1594)", async () => {
    const sibling: ServedValueRecord = {
      supplierPartyId: 7702n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.6600"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const cells = { "1": assignedCell("learned", "88.5500"), "2": assignedCell("learned", "88.6600") };
    const { read, computeCalls } = harness({ now: "2026-12-01T01:00:00Z", served: [sibling], cells, asked: [BUSINESSES[0]!] });
    expect((await read()).map((row) => row.eatbid.kind === "value" ? `${row.eatbid.position.baseRelativeRate} ${row.eatbid.basis}` : row.eatbid.kind)).toEqual(["88.5500 at-close"]);
    expect(computeCalls.map((call) => call.purpose)).toEqual([{ kind: "closed", opened: true }]);
  });

  test("업체로 이어지기 전에 본 번호는 첫 투찰이 명단에 실려 업체로 이어진 뒤에도 본 값이다(#1594)", async () => {
    const line: ServedValueRecord = {
      supplierPartyId: null, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.0700"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const linked = [{ registeredBusinessId: 3n, supplierPartyId: 7703n }];
    const { read, served } = harness({ now: "2026-12-01T01:00:00Z", served: [line], cells: { "3": assignedCell("learned", "88.0700") }, asked: linked });
    expect((await read())[0]?.eatbid).toMatchObject({ kind: "value", modelId: "k2", basis: "served-before-close", assigned: true });
    expect([...await served()]).toEqual([[3n, "learned-1 88.0700"]]);
  });

  test("업체로 이어지지 않은 사업장도 받은 번호를 이 계정이 봤으면 마감 뒤에 그 값을 본다(#1594)", async () => {
    const line: ServedValueRecord = {
      supplierPartyId: null, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.0700"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const { read, served } = harness({ now: "2026-12-01T01:00:00Z", served: [line], cells: { "3": assignedCell("learned", "88.0700") } });
    expect((await read())[2]?.eatbid).toMatchObject({ kind: "value", modelId: "k2", basis: "served-before-close", assigned: true });
    expect([...await served()]).toEqual([[3n, "learned-1 88.0700"]]);
  });

  test("자리 밖 공고에서 번호를 받았어도 이 계정이 본 적이 없으면 그 번호를 드러내지 않는다(#1594)", async () => {
    const tickets: Record<string, ReceivedValue> = { "1": { method: "learned", baseRelativeRate: rate("88.5500") }, "2": { method: "learned", baseRelativeRate: rate("88.6600") } };
    const cells: Record<string, NoticeValueCellRecord> = { "1": { kind: "not-offered" }, "2": { kind: "not-offered" }, "3": { kind: "not-offered" } };
    const line: ServedValueRecord = {
      supplierPartyId: 7702n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.6600"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const { read, served } = harness({ now: "2026-12-01T01:00:00Z", served: [line], cells, tickets });
    expect((await read()).map((row) => row.eatbid.kind === "value" ? String(row.eatbid.position.baseRelativeRate) : row.eatbid.kind))
      .toEqual(["not-offered", "88.6600", "not-offered"]);
    expect([...await served()]).toEqual([[2n, "learned-1 88.6600"]]);
  });

  test("계정 전체에 보인 전국 규칙 값은 번호를 본 기록이 아니다. 그 값 그대로를 받은 사업장은 본 값을 잃지 않고 형제의 번호는 쓰지 않는다(#1594)", async () => {
    const national: ServedValueRecord = {
      supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const cells = { "1": valueCell("learned", "88.1234"), "2": valueCell("segment-pick", "88.3000"), "3": valueCell("learned", "88.2000") };
    const tickets: Record<string, ReceivedValue> = {
      "1": { method: "learned", baseRelativeRate: rate("88.5500") }, "3": { method: "national-rule", baseRelativeRate: rate("88.0500") },
    };
    const { read, served, computeCalls } = harness({ now: "2026-12-01T01:00:00Z", served: [national], cells, tickets });
    expect((await read()).map((row) => row.eatbid.kind === "value" ? `${row.eatbid.position.baseRelativeRate} ${row.eatbid.basis}` : row.eatbid.kind))
      .toEqual(["88.1234 at-close", "88.3000 at-close", "88.0500 served-before-close"]);
    expect([...await served()].map(([id]) => id)).toEqual([3n]);
    expect(computeCalls.map((call) => call.purpose)).toEqual(computeCalls.map(() => ({ kind: "closed", opened: false })));
  });

  test("다른 사업장이 받은 전국 규칙 번호의 줄을 계정 전체에 보인 전국 값으로 읽지 않는다(#1594)", async () => {
    const line: ServedValueRecord = {
      supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1+split-3", baseRelativeRate: rate("88.0900"),
      lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
    };
    const cells = { "1": valueCell("national-rule", "88.0500"), "2": valueCell("national-rule", "88.0500"), "3": assignedCell("national-rule", "88.0900") };
    const { read, served } = harness({ now: "2026-12-01T01:00:00Z", served: [line], cells });
    expect((await read()).map((row) => row.eatbid.kind === "value" ? `${row.eatbid.position.baseRelativeRate} ${row.eatbid.basis}` : row.eatbid.kind))
      .toEqual(["88.0500 at-close", "88.0500 at-close", "88.0900 served-before-close"]);
    expect([...await served()].map(([id]) => id)).toEqual([3n]);
  });

  test("마감 뒤 재료를 읽지 못한 사업장은 전국 줄이 있어도 전국 값으로 메우지 않는다(#1308)", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const cells: Record<string, NoticeValueCellRecord> = { "1": { kind: "not-computed", readFailed: true } };
    const rows = await harness({ now: "2026-12-01T01:00:00Z", served, cells }).read();
    expect(rows.map((row) => row.eatbid.kind === "value" ? row.eatbid.modelId : row.eatbid.kind)).toEqual(["not-computed", "v6", "national"]);
  });

  test("계산 중이던 사업장과 이용권이 끝난 사업장을 계정의 전국 줄로 메우지 않는다(#1551)", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: null, method: "national-rule", methodVersion: "national-rule-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z") },
    ];
    const cells: Record<string, NoticeValueCellRecord> = {
      "1": { kind: "not-computed" }, "2": { kind: "no-pass" }, "3": valueCell("national-rule", "88.1000"),
    };
    const rows = await harness({ now: "2026-12-01T01:00:00Z", served, cells }).read();
    expect(rows.map((row) => row.eatbid.kind === "value" ? [row.eatbid.modelId, String(row.eatbid.position.baseRelativeRate)] : row.eatbid.kind))
      .toEqual(["not-computed", "no-pass", ["national", "88.0500"]]);
  });

  test("장부에 아무 줄도 없으면 마감 시각 기준(그 달·마감 전 마지막 참여 수)으로 고르고 장부에는 남기지 않는다", async () => {
    const { read, computeCalls, recorded, participationAsks } = harness({ now: "2026-12-01T01:00:00Z" });
    const rows = await read();
    expect(computeCalls).toHaveLength(1);
    // 마감 시각(11월 30일 15시 UTC = 12월 1일 0시 KST)의 KST 달이다.
    expect(computeCalls[0]).toMatchObject({ month: "2026-12", businessIds: [1n, 2n, 3n], shownNational: false });
    expect(computeCalls[0]?.asOf.toString()).toBe(CLOSES_AT.toString());
    // 참여 수는 공고 머리의 최신 관측이 아니라 마감 전 가장 나중 관측을 따로 묻는다.
    expect(participationAsks.map((before) => before.toString())).toEqual([CLOSES_AT.toString()]);
    expect(computeCalls[0]?.auctions[0]?.participation).toEqual({ bidCount: 12, observedAt: Temporal.Instant.from("2026-11-30T14:00:00Z") });
    expect(rows.map((row) => row.eatbid.kind === "value" ? `${row.eatbid.modelId} ${row.eatbid.basis}` : row.eatbid.kind)).toEqual([
      "k2 at-close", "v6 at-close", "national at-close",
    ]);
    expect(recorded).toHaveLength(0);
  });

  test("마감 전인데 열린 공고 스냅숏에 없으면 값을 내지 않는다 — 앞으로 올 마감 시각으로 고르지 않고 장부도 읽지 않는다", async () => {
    const served: ServedValueRecord[] = [
      { supplierPartyId: 7701n, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate("88.1234"), lastServedAt: Temporal.Instant.from("2026-11-30T09:00:00Z") },
    ];
    const { read, computeCalls, recorded } = harness({ now: "2026-11-30T10:00:00Z", served });
    const rows = await read();
    expect(rows.map((row) => row.eatbid.kind)).toEqual(["not-computed", "not-computed", "not-computed"]);
    expect(computeCalls).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  test("마감 시각을 모르고 열린 공고에도 없으면 고를 재료가 없어 계산 전이다", async () => {
    const { read, computeCalls } = harness({ now: "2026-12-01T01:00:00Z", deadlineAt: null });
    const rows = await read();
    expect(rows.map((row) => row.eatbid.kind)).toEqual(["not-computed", "not-computed", "not-computed"]);
    expect(computeCalls).toHaveLength(0);
  });
});

describe("명단이 나온 뒤 사업장이 마감 전에 본 값(#1617)", () => {
  const OPENED = "2026-12-01T02:00:00Z";
  const NATIONAL: ServedValueRecord = {
    supplierPartyId: null, method: "national-rule", methodVersion: "national-1", baseRelativeRate: rate("88.0500"), lastServedAt: Temporal.Instant.from("2026-11-30T08:00:00Z"),
  };
  const ownLine = (supplierPartyId: bigint, text: string): ServedValueRecord => ({
    supplierPartyId, method: "learned", methodVersion: "learned-1", baseRelativeRate: rate(text), lastServedAt: Temporal.Instant.from("2026-11-30T09:00:00Z"),
  });

  test("업체 줄이 있는 사업장은 그 값이고, 전국 줄이 없으면 다시 고르지 않는다", async () => {
    const { served, computeCalls, recorded } = harness({ now: OPENED, served: [ownLine(7702n, "88.3000")] });
    // 1과 3은 본 값이 없어 싣지 않는다.
    expect([...await served()]).toEqual([[2n, "learned-1 88.3000"]]);
    expect(computeCalls).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  test("전국 줄은 그 값을 본 사업장에만 준다 — 자기 값이 있었을 사업장은 다시 고른 값으로 채우지 않고 비운다", async () => {
    const cells = { "1": valueCell("learned", "88.1234"), "2": valueCell("national-rule", "88.0700") };
    const { served, computeCalls } = harness({ now: OPENED, served: [NATIONAL], cells });
    expect([...await served()].sort(([a], [b]) => Number(a - b))).toEqual([[2n, "national-1 88.0500"], [3n, "national-1 88.0500"]]);
    expect(computeCalls.map((call) => [call.purpose, call.businessIds])).toEqual([[{ kind: "closed", opened: false }, [1n, 2n, 3n]]]);
  });

  test("그때 본 전국 값은 지금의 이용권과 자리가 달라져도 남도록, 전국 값이었는지 가릴 때 지금의 이용권과 자리를 묻지 않는다(#1594)", async () => {
    const { read, served, computeCalls } = harness({ now: OPENED, served: [NATIONAL, ownLine(7701n, "88.5500")] });
    expect([...(await served()).keys()].sort()).toEqual([1n, 3n]);
    // 본 줄이 있는 1은 묻지 않는다.
    expect(computeCalls.map((call) => [call.ignoresAccess, call.businessIds])).toEqual([[true, [2n, 3n]]]);
    // 명단 전 칸은 지금 볼 수 있는 값도 함께 내므로 이용권과 자리를 묻는다.
    await read();
    expect(computeCalls[1]?.ignoresAccess).toBeUndefined();
  });

  test("마감 뒤 칸이 장부에서 가져온 값과 같다 — 두 칸이 같은 규칙을 쓴다", async () => {
    const cells: Record<string, NoticeValueCellRecord> = {
      "1": valueCell("learned", "88.1234"), "2": valueCell("national-rule", "88.0700"), "3": { kind: "not-computed", readFailed: true },
    };
    for (const lines of [[], [NATIONAL], [ownLine(7701n, "88.5500")], [ownLine(7701n, "88.5500"), NATIONAL]]) {
      const subject = harness({ now: OPENED, served: lines, cells });
      const fromCell = (await subject.read()).flatMap((row) =>
        row.eatbid.kind === "value" && row.eatbid.basis === "served-before-close" ? [[row.registeredBusinessId, String(row.eatbid.position.baseRelativeRate)]] : []);
      const received = [...await subject.served()].map(([id, text]) => [id, text.split(" ")[1]]).sort(([a], [b]) => Number((a as bigint) - (b as bigint)));
      expect(received).toEqual(fromCell);
    }
  });

  test("마감 시각을 모르면 언제까지가 마감 전인지 몰라 아무 값도 내지 않는다", async () => {
    const { served, computeCalls } = harness({ now: OPENED, deadlineAt: null, served: [ownLine(7702n, "88.3000"), NATIONAL] });
    expect((await served()).size).toBe(0);
    expect(computeCalls).toHaveLength(0);
  });
});
