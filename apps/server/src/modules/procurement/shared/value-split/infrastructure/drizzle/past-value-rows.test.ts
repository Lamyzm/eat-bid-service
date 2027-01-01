import { expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { createUnitOfWork, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../../../platform/event-loop/long-computation";
import { DrizzlePastNoticeReader } from "./drizzle-past-notice-reader";
import { DrizzleTicketStore } from "./drizzle-ticket-store";

const AT = "2026-06-15T02:00:00Z";
const IDS = [1n, 2n, 3n, 4n, 5n, 6n];

/** 줄 하나를 옮기는 일이 한 조각(8ms)보다 오래 걸리게 한다. */
function slowly<Row extends object>(row: Row, key: keyof Row): Row {
  const value = row[key];
  return Object.defineProperty({ ...row }, key, {
    get: () => {
      const until = performance.now() + 10;
      while (performance.now() < until);
      return value;
    },
  });
}

/** `read`가 줄을 옮기는 동안 다른 요청이 받은 차례 수다. */
async function turnsDuring(rows: readonly object[], read: (transaction: TransactionHandle, work: LongComputation) => Promise<unknown>): Promise<number> {
  const database = createUnitOfWork({ transaction: (work) => work({ execute: async () => rows }) });
  let reading = true;
  let turns = 0;
  const otherRequest = () => {
    if (!reading) return;
    turns += 1;
    setImmediate(otherRequest);
  };
  setImmediate(otherRequest);
  await database.run((transaction) => read(transaction, new LongComputation()));
  reading = false;
  return turns;
}

test("지난 값의 줄을 옮기는 읽기는 모두 줄 사이에 밀린 다른 요청에 차례를 준다", async () => {
  const past = new DrizzlePastNoticeReader();
  const store = new DrizzleTicketStore();
  const asked = { supplierPartyIds: [71n], auctionAttemptIds: IDS };
  const turns = {
    "공고 사실": await turnsDuring(
      IDS.map((id) => slowly({ auction_attempt_id: `${id}`, base_amount: "1000.00", planned_amount: "990.00", entered_parties: null, ratios: null, owners: null }, "base_amount")),
      (transaction, work) => past.notices(transaction, asked, work),
    ),
    "값 목록": await turnsDuring(
      IDS.map((id) => slowly({ auction_attempt_id: `${id}`, supplier_party_id: "71", ticket_multiples: [9_985] }, "supplier_party_id")),
      (transaction, work) => past.lists(transaction, { ...asked, scoreBuildId: 1n }, work),
    ),
    "저장한 번호": await turnsDuring(
      IDS.map((id) => slowly({
        ticket_id: `${id}`, auction_attempt_id: `${id}`, workspace_id: "4", business_number: "9000000071", registered_business_id: "11", base_amount: "1000.00",
        assignment_sequence: 1, ordering_bid_count: 0, floor_rate: "90.000", multiple_ten_thousandths: 9_985, amount: "898.65", reason: "own", method: "learned",
        method_version: "0123456789ab+split-2", basis_period: null, basis_observed_through: null, basis_count: null, basis_supplier_party_id: null,
      }, "workspace_id")),
      (transaction, work) => store.readTickets(transaction, { auctionAttemptIds: IDS, groupWorkspaceIds: [4n], businessNumbers: ["9000000071"] }, work),
    ),
    "올라온 시각과 지역": await turnsDuring(
      IDS.map((id) => slowly({ auction_attempt_id: `${id}`, posted_at: AT, area_ids: ["5"], item_ids: ["7"] }, "posted_at")),
      (transaction, work) => store.readNotices(transaction, IDS, work),
    ),
    "넣은 횟수": await turnsDuring(
      [{ supplier_party_id: "71", months: IDS.map(() => slowly({ opened_month: "2026-06", area_ids: ["5"], item_ids: null, auction_count: 3, first_opened_at: AT }, "first_opened_at")) }],
      (transaction, work) => store.readBidMonths(transaction, {
        supplierPartyIds: [71n], openedFrom: Temporal.Instant.from(AT), openedBefore: Temporal.Instant.from(AT), areaIds: [5n], itemIds: [7n],
      }, work),
    ),
  };
  expect(Object.entries(turns).filter(([, count]) => count < IDS.length - 1)).toEqual([]);
});
