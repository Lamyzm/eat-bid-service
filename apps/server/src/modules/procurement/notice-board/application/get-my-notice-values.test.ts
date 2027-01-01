import { describe, expect, test } from "bun:test";

import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { myNoticeValueStatesV1ResponseSchema } from "@eatbid/contracts";

import { amountAccessGate, noSeatGate, type AmountAccessGate } from "../../../../../fixtures/amount-access.fixture";
import { area, auction, learnedValues, linked, principal, rounds } from "../../../../../fixtures/get-my-bid-board.fixture";
import { accountLearnedFirm } from "../../../../../fixtures/learned-firm.fixture";
import { learnedReaderOf, marketRoundsOf } from "../../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../../fixtures/value-reads.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { EMPTY_ITEM_HISTORY } from "../../application/bid-board-item-history-reader";
import { NO_BID_DISPLAY_LEDGER, type BidDisplayEntry, type BidDisplayLedger } from "../../application/bid-display-ledger";
import { DecideLearnedPick } from "../../application/decide-learned-pick";
import { DecideMarketPick } from "../../application/decide-market-pick";
import { GetBusinessBidValue } from "../../application/get-business-bid-value";
import type { OpenAuctionReader, OpenAuctionRecord } from "../../application/open-auction-reader";
import { toMyNoticeValuesResponse, toMyNoticeValueStatesResponse } from "../presentation/http/notice-values.presenter";
import { GetMyNoticeValues, type MyNoticeValuesRecord } from "./get-my-notice-values";
import { ownAccountValues } from "../../../../../fixtures/account-values.fixture";
import type { AccountValueGate } from "../../shared/value-split/application/account-value-gate";

const YANGSAN = area(15660n, "경남/양산시");
const EIGHTY_EIGHT = bidRate(canonicalDecimal("88.000", 3));

const unobserved = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId),
  supplier: { kind: "unobserved" },
});

function readerOf(auctions: readonly OpenAuctionRecord[]): OpenAuctionReader {
  return {
    listOpen: async (query) => {
      const found = auctions.filter((candidate) => query.auctionAttemptIds?.includes(candidate.auctionAttemptId) ?? true);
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
  };
}

interface PartOptions {
  readonly businesses: readonly RegisteredBusinessRecord[];
  /** 학습 값 줄을 읽지 못하는 업체다. */
  readonly unreadFirms?: readonly bigint[];
}

function parts(options: PartOptions) {
  const clock = fixedClock(Temporal.Instant.from("2026-10-12T14:50:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses: RegisteredBusinessReader = {
    find: async (_snapshot, input) => {
      const business = options.businesses.find((entry) => entry.registeredBusinessId === input.registeredBusinessId);
      return business === undefined ? { kind: "not-found" } : { kind: "found", business };
    },
    list: async () => options.businesses,
  };
  const decide = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: async () => rounds }), clock, valueReads());
  const learned = new DecideLearnedPick(
    snapshot,
    accountLearnedFirm({ businesses: options.businesses }),
    learnedReaderOf({
      read: async (input) => {
        if (options.unreadFirms?.includes(input.supplierPartyId) === true) throw new Error("읽지 못했다");
        return learnedValues;
      },
    }),
    decide,
    valueReads(),
  );
  return { clock, snapshot, businesses, learned };
}

function subject(options: PartOptions & {
  readonly auctions: readonly OpenAuctionRecord[];
  readonly access?: AmountAccessGate;
  readonly ledger?: BidDisplayLedger;
  readonly accountValues?: AccountValueGate;
}) {
  const { clock, learned } = parts(options);
  return new GetMyNoticeValues(
    readerOf(options.auctions),
    learned,
    options.access ?? amountAccessGate(),
    { read: async () => EMPTY_ITEM_HISTORY },
    options.ledger ?? NO_BID_DISPLAY_LEDGER,
    clock,
    options.accountValues ?? ownAccountValues(),
  );
}

const run = (target: GetMyNoticeValues, ids: readonly bigint[], businessIds: readonly bigint[] | null = null, includeValueModels = false) =>
  new EffectRunner().run(target.execute({ principal, auctionAttemptIds: ids, businessIds, includeValueModels, shown: "values" }));

/** 줄마다 [전국 값, 사업장 칸들, 표 한 칸]을 사람이 읽는 말로 접는다. */
function shape(record: MyNoticeValuesRecord) {
  return record.rows.map((row) => ({
    auction: row.auctionAttemptId,
    national: row.national.kind,
    cells: row.businesses.map((entry) => [
      entry.registeredBusinessId,
      entry.cell.kind === "value"
        ? `${entry.cell.value.method}${entry.cell.nationalReason === null ? "" : `:${entry.cell.nationalReason.kind}`}`
        : entry.cell.kind,
    ]),
    summary: row.summary.kind === "none" ? `none:${row.summary.reason}` : row.summary.kind,
  }));
}

function rateOf(position: { readonly baseRelativeRate: string }): string {
  return position.baseRelativeRate;
}

describe("넣을 공고 보이는 쪽 값(getMyNoticeValues, #1246)", () => {
  test("자기 값 사업장과 전국 규칙 사업장이 섞이면 표 한 칸은 전국 규칙 칸까지 넣은 범위이고 사업장 칸에 전국 값 까닭이 붙는다", async () => {
    const record = await run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [linked(101n), unobserved(105n)] }), [1n]);
    expect(shape(record)).toEqual([{
      auction: 1n,
      national: "value",
      cells: [[101n, "learned"], [105n, "national-rule:few-bids"]],
      summary: "business-range",
    }]);
    const row = record.rows[0]!;
    const rates = row.businesses.flatMap((entry) => (entry.cell.kind === "value" ? [rateOf(entry.cell.value.position)] : []));
    const sorted = [...rates].sort((left, right) => Number(left) - Number(right));
    if (row.summary.kind !== "business-range") throw new Error("범위여야 한다");
    expect([rateOf(row.summary.low), rateOf(row.summary.high)]).toEqual([sorted[0]!, sorted.at(-1)!]);
    // 전국 규칙 칸의 값은 공고의 전국 값과 같다 — 규칙은 업체를 보지 않는다.
    const national = row.businesses.find((entry) => entry.registeredBusinessId === 105n)!.cell;
    if (national.kind !== "value" || row.national.kind !== "value") throw new Error("값이어야 한다");
    expect(rateOf(national.value.position)).toBe(rateOf(row.national.position));
  });

  test("값 있는 사업장이 모두 전국 규칙이면 표 한 칸은 사업장 값이 아니라 전국 값이다", async () => {
    const record = await run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [unobserved(105n), unobserved(106n)] }), [1n]);
    expect(shape(record)[0]!.summary).toBe("national");
    const row = record.rows[0]!;
    if (row.summary.kind !== "national" || row.national.kind !== "value") throw new Error("전국 값이어야 한다");
    expect(rateOf(row.summary.position)).toBe(rateOf(row.national.position));
  });

  test("자기 값 사업장 하나면 표 한 칸은 그 사업장 값 하나다", async () => {
    const record = await run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [linked(101n)] }), [1n]);
    expect(shape(record)[0]).toMatchObject({ cells: [[101n, "learned"]], summary: "business" });
  });

  test("읽지 못한 사업장이 있고 나머지가 모두 전국 규칙이면 표 한 칸은 전국 값이 아니라 계산 전이다(#1323)", async () => {
    const record = await run(subject({
      auctions: [auction({ auctionAttemptId: 1n })],
      businesses: [linked(101n), unobserved(105n)],
      unreadFirms: [101n],
    }), [1n]);
    expect(shape(record)).toEqual([{
      auction: 1n,
      national: "value",
      cells: [[101n, "not-computed"], [105n, "national-rule:few-bids"]],
      summary: "none:not-computed",
    }]);
  });

  test("자기 값 사업장이 있으면 읽지 못한 사업장이 있어도 값을 내고, 빠진 사업장은 응답의 사업장 칸이 계산 전으로 말한다(#1323)", async () => {
    const record = await run(subject({
      auctions: [auction({ auctionAttemptId: 1n })],
      businesses: [linked(101n), linked(102n)],
      unreadFirms: [102n],
    }), [1n]);
    expect(shape(record)[0]).toMatchObject({ cells: [[101n, "learned"], [102n, "not-computed"]], summary: "business" });
    const wire = toMyNoticeValuesResponse(record, false).rows[0]!;
    expect(wire.businesses.map((entry) => entry.cell.state)).toEqual(["value", "not-computed"]);
  });

  test("사업장 없는 계정은 사업장 칸 없이 전국 값을 받고 표 한 칸도 전국 값이다(E2)", async () => {
    const record = await run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [] }), [1n]);
    expect(shape(record)).toEqual([{ auction: 1n, national: "value", cells: [], summary: "national" }]);
    expect(record.businesses).toEqual([]);
  });

  test("물은 순서대로 열린 공고만 싣고 그 사이 닫힌 공고는 말없이 뺀다", async () => {
    const record = await run(subject({
      auctions: [auction({ auctionAttemptId: 1n }), auction({ auctionAttemptId: 2n })],
      businesses: [linked(101n)],
    }), [2n, 999n, 1n, 2n]);
    expect(record.rows.map((row) => row.auctionAttemptId)).toEqual([2n, 1n]);
  });

  test("이용권이 없으면 하한 90% 공고는 기초금액이 없어도 모두 이용권 없음이고 88%는 그대로 `–`이며 장부에 아무것도 남지 않는다(E5)", async () => {
    const recorded: BidDisplayEntry[] = [];
    const asked: { workspaceId: bigint; auctionAttemptIds: readonly bigint[] }[] = [];
    const auctions = [
      auction({ auctionAttemptId: 1n }),
      auction({ auctionAttemptId: 2n, baseAmount: null }),
      auction({ auctionAttemptId: 3n, floorRate: EIGHTY_EIGHT }),
    ];
    const record = await run(subject({
      auctions,
      businesses: [linked(101n), unobserved(105n)],
      access: { forWorkspace: async (input) => { asked.push({ workspaceId: input.workspaceId, auctionAttemptIds: [...input.auctionAttemptIds] }); return noSeatGate().forWorkspace(input); } },
      ledger: { record: async (input) => { recorded.push(...input.entries); } },
    }), [1n, 2n, 3n]);
    expect(shape(record)).toEqual([
      { auction: 1n, national: "no-pass", cells: [[101n, "no-pass"], [105n, "no-pass"]], summary: "none:no-pass" },
      { auction: 2n, national: "no-pass", cells: [[101n, "no-pass"], [105n, "no-pass"]], summary: "none:no-pass" },
      {
        auction: 3n,
        national: "floor-rate-excluded",
        cells: [[101n, "floor-rate-excluded"], [105n, "floor-rate-excluded"]],
        summary: "none:floor-rate-excluded",
      },
    ]);
    // 이용권은 기초금액과 상관없이 90% 공고마다 묻고, 88%는 묻지 않는다.
    expect(asked).toEqual([{ workspaceId: 4n, auctionAttemptIds: [1n, 2n] }]);
    expect(recorded).toEqual([]);
  });

  test("값 비전송(#1150): 이용권이 없으면 응답 어디에도 앞으로 넣을 값(%·원)이 없다", async () => {
    const input = { auctions: [auction({ auctionAttemptId: 1n })], businesses: [linked(101n), unobserved(105n)] };
    const valued = await run(subject(input), [1n]);
    const leaks = valued.rows.flatMap((row) => [
      ...row.businesses.flatMap((entry) => entry.cell.kind === "value" ? [entry.cell.value.position.amount.amount, entry.cell.value.position.baseRelativeRate] : []),
      ...(row.national.kind === "value" ? [row.national.position.amount.amount, row.national.position.baseRelativeRate] : []),
    ]);
    expect(leaks.length).toBeGreaterThan(0);
    const hidden = await run(subject({ ...input, access: noSeatGate() }), [1n]);
    const text = JSON.stringify(toMyNoticeValuesResponse(hidden, false));
    for (const leak of leaks) expect(text.includes(leak)).toBe(false);
  });

  test("값이 있는지만 물으면 표 한 칸과 같은 판정을 금액 없이 내고 장부에 남기지 않는다(#1546)", async () => {
    const recorded: BidDisplayEntry[] = [];
    const input = {
      auctions: [
        auction({ auctionAttemptId: 1n }),
        auction({ auctionAttemptId: 2n, baseAmount: null }),
        auction({ auctionAttemptId: 3n, floorRate: EIGHTY_EIGHT }),
      ],
      businesses: [linked(101n), unobserved(105n)],
      ledger: { record: async (entry: { readonly entries: readonly BidDisplayEntry[] }) => { recorded.push(...entry.entries); } },
    };
    // 9는 물었지만 지금 열린 공고가 아니라 답에서 빠진다.
    const asked = { principal, auctionAttemptIds: [1n, 2n, 3n, 9n], businessIds: null, includeValueModels: false } as const;
    const states = toMyNoticeValueStatesResponse(await new EffectRunner().run(subject(input).execute({ ...asked, shown: "states" })));
    expect(states.rows).toEqual([
      { auctionId: "1", state: "value" },
      { auctionId: "2", state: "not-computed" },
      { auctionId: "3", state: "floor-rate-excluded" },
    ]);
    expect(myNoticeValueStatesV1ResponseSchema.parse(states)).toEqual(states);
    expect(recorded).toEqual([]);
    const shown = toMyNoticeValuesResponse(await run(subject(input), [1n, 2n, 3n]), true);
    expect(shown.rows.map((row) => row.summary.kind === "none" ? row.summary.reason : "value")).toEqual(states.rows.map((row) => row.state));
    expect(recorded.length).toBeGreaterThan(0);
  });

  test("이용권 판정이 실패하면(unavailable) 이용권 없음이라 말하지 않고 계산 전이다", async () => {
    const record = await run(subject({
      auctions: [auction({ auctionAttemptId: 1n })],
      businesses: [linked(101n), unobserved(105n)],
      access: amountAccessGate({ withheld: new Map([[1n, "unavailable"]]) }),
    }), [1n]);
    expect(shape(record)).toEqual([{
      auction: 1n,
      national: "not-computed",
      cells: [[101n, "not-computed"], [105n, "not-computed"]],
      summary: "none:not-computed",
    }]);
  });

  test("참여 수 미관측(계산 전)·참여 수가 규칙 아래(내지 않음)는 하한 88%의 `–`와 서로 다른 말이다(필수 6)", async () => {
    const auctions = [
      auction({ auctionAttemptId: 3n, floorRate: EIGHTY_EIGHT }),
      auction({ auctionAttemptId: 4n, bidCount: null }),
      auction({ auctionAttemptId: 5n, bidCount: 1 }),
    ];
    const expected = [
      ["floor-rate-excluded", "none:floor-rate-excluded"],
      ["not-computed", "none:not-computed"],
      ["not-offered", "none:not-offered"],
    ];
    const withBusiness = shape(await run(subject({ auctions, businesses: [unobserved(105n)] }), [3n, 4n, 5n]));
    expect(withBusiness.map((row) => [row.national, row.summary])).toEqual(expected);
    expect(withBusiness.map((row) => row.cells[0]![1])).toEqual(expected.map(([state]) => state));
    const accountOnly = shape(await run(subject({ auctions, businesses: [] }), [3n, 4n, 5n]));
    expect(accountOnly.map((row) => [row.national, row.summary])).toEqual(expected);
    expect(new Set(expected.map(([state]) => state)).size).toBe(3);
  });

  test("남의 사업장 id를 하나라도 고르면 403이다", async () => {
    await expect(run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [linked(101n)] }), [1n], [101n, 999n]))
      .rejects.toBeInstanceOf(RegisteredBusinessForbidden);
  });

  test("고른 사업장만 칸을 받는다", async () => {
    const record = await run(subject({ auctions: [auction({ auctionAttemptId: 1n })], businesses: [linked(101n), unobserved(105n)] }), [1n], [105n]);
    expect(shape(record)[0]).toMatchObject({ cells: [[105n, "national-rule:few-bids"]], summary: "national" });
    expect(record.businesses).toEqual([{ registeredBusinessId: 105n, supplierPartyId: null }]);
  });

  test("응답에 실은 값은 화면 장부에 남는다 — 사업장 칸은 그 업체 줄, 전국 값은 계정 줄이다", async () => {
    const recorded: BidDisplayEntry[] = [];
    await run(subject({
      auctions: [auction({ auctionAttemptId: 1n })],
      businesses: [linked(101n), unobserved(105n)],
      ledger: { record: async (input) => { recorded.push(...input.entries); } },
    }), [1n]);
    const lines = new Set(recorded.map((entry) => `${entry.auctionAttemptId}/${entry.method}/${entry.supplierPartyId ?? "계정"}`));
    expect([...lines].sort()).toEqual(["1/learned/101", "1/national-rule/계정"]);
  });

  test("방식별 값(include=value-models)은 물었을 때만 싣고 88% 공고에는 빈 목록이다", async () => {
    const auctions = [auction({ auctionAttemptId: 3n, floorRate: EIGHTY_EIGHT })];
    const target = subject({ auctions, businesses: [linked(101n), linked(102n)] });
    expect((await run(target, [3n], null, true)).rows[0]!.valueModels).toEqual([]);
    expect((await run(target, [3n], null, false)).rows[0]!.valueModels).toBeUndefined();
  });
});

describe("확장과 같은 값(E4, #530)", () => {
  test("자리 안이면 같은 값을, 자리 밖이면 같은 상태를 확장(getMyBusinessBidValue)과 함께 낸다", async () => {
    const open = auction({ auctionAttemptId: 1n, eligibilityAreas: [YANGSAN] });
    const businesses = [linked(101n), unobserved(105n)];
    for (const access of [amountAccessGate(), amountAccessGate({ withheld: new Map([[1n, "out-of-seat"]]) })]) {
      const notice = await run(subject({ auctions: [open], businesses, access }), [1n]);
      const { clock, snapshot, businesses: reader, learned } = parts({ businesses });
      const extension = new GetBusinessBidValue(snapshot, reader, readerOf([open]), learned, clock, NO_BID_DISPLAY_LEDGER, access, ownAccountValues());
      for (const business of businesses) {
        const shown = await new EffectRunner().run(extension.execute({
          principal,
          registeredBusinessId: business.registeredBusinessId,
          bidNo: open.displayBidNo ?? "",
        }));
        if (shown.state !== "valued") throw new Error("확장이 공고를 찾아야 한다");
        const cell = notice.rows[0]!.businesses.find((entry) => entry.registeredBusinessId === business.registeredBusinessId)!.cell;
        const shapeOf = (value: typeof shown.value) => value.kind === "value" ? [value.method, value.position] : [value.kind];
        if (cell.kind === "floor-rate-excluded" || cell.kind === "not-opened") throw new Error("하한 90% 공고의 값 칸이어야 한다");
        expect(shapeOf(cell.kind === "value" ? cell.value : cell)).toEqual(shapeOf(shown.value));
      }
    }
  });
});
