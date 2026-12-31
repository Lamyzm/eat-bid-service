/**
 * 사업장 값을 내는 다섯 자리(확장, 넣을 공고의 보이는 쪽·목록 칸·목록 값, 공고 상세)를 같은 관문으로 세우고, 자리마다 보인 금액을 사업장별로 돌려준다.
 * 배정 규칙이 달라도 다섯 자리가 같은 값을 내는지는 같은 방법으로 본다.
 */
import { fixedClock, Temporal } from "@eatbid/domain";

import { GetMyAuctionBidValues } from "../src/modules/procurement/application/auction-bid-values";
import { EMPTY_ITEM_HISTORY } from "../src/modules/procurement/application/bid-board-item-history-reader";
import { NO_BID_DISPLAY_LEDGER, type BidDisplayLedger } from "../src/modules/procurement/application/bid-display-ledger";
import type { AccountValueRecord } from "../src/modules/procurement/application/decide-business-value";
import { DecideLearnedPick } from "../src/modules/procurement/application/decide-learned-pick";
import { DecideMarketPick } from "../src/modules/procurement/application/decide-market-pick";
import { GetBusinessBidValue } from "../src/modules/procurement/application/get-business-bid-value";
import type { OpenAuctionReader } from "../src/modules/procurement/application/open-auction-reader";
import { GetMyNoticeValues } from "../src/modules/procurement/notice-board/application/get-my-notice-values";
import type { AccountValueGate } from "../src/modules/procurement/shared/value-split/application/account-value-gate";
import type { RegisteredBusinessRecord } from "../src/modules/account/application/account-repository";
import type { RegisteredBusinessReader } from "../src/modules/account/application/registered-business-reader";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";
import { EffectRunner } from "../src/platform/effect/effect-runner";
import { amountAccessGate } from "./amount-access.fixture";
import { area, auction, board, learnedValues, linked, principal, rounds, runWith } from "./get-my-bid-board.fixture";
import { accountLearnedFirm } from "./learned-firm.fixture";
import { learnedReaderOf, marketRoundsOf } from "./per-firm-readers";
import { valueReads } from "./value-reads.fixture";

const GIMHAE = area(15653n, "경남/김해시");
export const notice = auction({ auctionAttemptId: 1n, eligibilityAreas: [GIMHAE] });
/** 계정당 사업장 열 곳이다. 하나는 지난 기록이 없고 하나는 원본 업체로 아직 이어지지 않았다. */
export const businesses: readonly RegisteredBusinessRecord[] = Array.from({ length: 10 }, (_, index) => {
  const business = { ...linked(BigInt(101 + index)), businessNumber: String(9_000_000_100 + index) };
  return index === 9 ? { ...business, supplier: { kind: "unobserved" } } : business;
});
const ids = businesses.map((business) => business.registeredBusinessId);
export const areas = ids.map((registeredBusinessId) => ({ registeredBusinessId, source: "past-bids" as const, areas: [GIMHAE] }));

export type Shown = ReadonlyMap<bigint, string>;
const amountOf = (value: AccountValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;

export function surfaces(
  accountValues: AccountValueGate,
  ledger: BidDisplayLedger = NO_BID_DISPLAY_LEDGER,
  /** `states`는 값이 있는지만 묻는 조회(`listMyNoticeValueStates`)다. 보이는 쪽 값과 같은 use case를 쓴다. */
  asked: "values" | "states" = "values",
): Readonly<Record<string, () => Promise<Shown>>> {
  const clock = fixedClock(Temporal.Instant.from("2026-10-12T14:50:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const registrations: RegisteredBusinessReader = {
    find: async (_snapshot, input) => ({ kind: "found", business: businesses.find((entry) => entry.registeredBusinessId === input.registeredBusinessId)! }),
    list: async () => businesses,
  };
  const reader: OpenAuctionReader = {
    listOpen: async () => ({
      kind: "page",
      page: {
        auctions: [notice], nextCursor: null, sampleCount: 1, eligibilityMatchedCount: 1, eligibilityUnobservedCount: 0,
        snapshotLineage: null, orgSummaryLineage: null,
      },
    }),
  };
  const learned = new DecideLearnedPick(
    snapshot,
    accountLearnedFirm({ businesses }),
    learnedReaderOf({ read: async () => learnedValues }),
    new DecideMarketPick(snapshot, registrations, marketRoundsOf({ findRounds: async () => rounds }), clock, valueReads()),
    valueReads(),
  );
  const access = amountAccessGate();
  const items = { read: async () => EMPTY_ITEM_HISTORY };
  const runner = new EffectRunner();
  const extension = new GetBusinessBidValue(snapshot, registrations, reader, learned, clock, ledger, access, accountValues);
  const notices = new GetMyNoticeValues(reader, learned, access, items, ledger, clock, accountValues);
  const detail = new GetMyAuctionBidValues(reader, learned, access, { read: async () => areas }, items, ledger, clock, accountValues);
  const list = (cells: boolean) => async () => {
    const subject = board({ auctions: [notice], businesses, learnedValues, businessAreas: areas, accountValues });
    const record = await runWith(subject, cells ? { businessCells: true } : { businessValues: true });
    if (record.state !== "confirmed") throw new Error("목록이 있어야 한다");
    const row = record.rows[0]!;
    return new Map(cells
      ? row.businessCells!.map((entry) => [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind])
      : row.businessValues!.map((entry) => [entry.registeredBusinessId, amountOf(entry.value)]));
  };
  return {
    "확장": async () => {
      const shown = new Map<bigint, string>();
      // 확장은 로그인한 사업장 하나씩 묻는다. 늦게 등록한 사업장부터 연다.
      for (const registeredBusinessId of [...ids].reverse()) {
        const record = await runner.run(extension.execute({ principal, registeredBusinessId, bidNo: notice.displayBidNo ?? "" }));
        if (record.state !== "valued") throw new Error("공고가 있어야 한다");
        shown.set(registeredBusinessId, amountOf(record.value));
      }
      return shown;
    },
    "넣을 공고 보이는 쪽": async () => {
      const record = await runner.run(notices.execute({ principal, auctionAttemptIds: [1n], businessIds: null, includeValueModels: false, shown: asked }));
      return new Map(record.rows[0]!.businesses.map((entry) =>
        [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind]));
    },
    "공고 상세": async () => {
      const record = await runner.run(detail.execute({ principal, auctionAttemptId: 1n }));
      if (record.state !== "open") throw new Error("열린 공고여야 한다");
      return new Map(record.cells.map((entry) => [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind]));
    },
    "넣을 공고 목록 칸": list(true),
    "넣을 공고 목록 값": list(false),
  };
}

export const sorted = (shown: Shown) => [...shown].sort(([left], [right]) => Number(left - right));
