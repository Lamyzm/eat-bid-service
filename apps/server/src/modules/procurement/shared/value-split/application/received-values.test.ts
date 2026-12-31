import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { pastTicketOf } from "../../../../../../fixtures/past-splits.fixture";
import { MemoryTicketStore } from "../../../../../../fixtures/ticket-values.fixture";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import type { LedgerEatbid } from "../../../application/auction-ledger-row";
import { ReceivedValues } from "./received-values";
import type { StoredTicket } from "./ticket-store";

const WORKSPACE = 4n;
const AUCTION = 900n;
const BASE = krw(canonicalDecimal("1000000.00", 2));
const HANDLE = {} as TransactionHandle;
const COMPUTED: LedgerEatbid = {
  state: "value",
  value: { rate: baseRelativeBidRate(canonicalDecimal("89.9000", 4)), amount: krw(canonicalDecimal("899000.00", 2)) },
  modelVersion: "0123456789ab",
};

/** 업체 번호가 71이면 사업장 번호는 11이다. */
const business = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: `90000000${registeredBusinessId + 60n}`,
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId: registeredBusinessId + 60n },
  location: null,
});

const ticket = (party: bigint, cell: number, overrides: Partial<StoredTicket> = {}) => pastTicketOf(AUCTION, party, cell, 1, { baseAmount: BASE, ...overrides });

async function received(...tickets: readonly StoredTicket[]) {
  const store = new MemoryTicketStore([]);
  store.tickets.push(...tickets);
  return new ReceivedValues({ businesses: { list: async () => [11n, 12n].map(business) }, tickets: store }).read(HANDLE, { workspaceId: WORKSPACE, auctionAttemptId: AUCTION });
}

describe("마감 전에 받은 eatbid 값", () => {
  test("스위치가 꺼졌으면 따로 계산한 값을 그대로 낸다", async () => {
    const of = await new ReceivedValues(null).read(HANDLE, { workspaceId: WORKSPACE, auctionAttemptId: AUCTION });
    expect(of(11n, BASE, COMPUTED)).toBe(COMPUTED);
  });

  test("번호를 받았으면 그 배수의 값과 그때의 판을 낸다", async () => {
    const of = await received(ticket(71n, 9985), ticket(72n, 9972, { sequence: 2 }));
    expect(of(12n, BASE, COMPUTED)).toEqual({
      state: "value",
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.7480", 4)), amount: krw(canonicalDecimal("897480.00", 2)) },
      modelVersion: "0123456789ab+split-2",
    });
    // 따로 계산한 값이 없어도 받은 번호가 있으면 받은 값이다.
    expect(of(11n, BASE, { state: "none", reason: "not-computed" }).state).toBe("value");
  });

  test("기초금액이 바뀐 공고는 받은 배수를 새 기초금액에 곱한다", async () => {
    const of = await received(ticket(71n, 9985));
    const value = of(11n, krw(canonicalDecimal("2000000.00", 2)), COMPUTED);
    expect(value.state === "value" && value.value.amount.amount).toBe(canonicalDecimal("1797300.00", 2));
  });

  test("번호를 받지 않은 사업장은 형제가 받았어도 원래 받을 값을 보인다", async () => {
    const of = await received(ticket(71n, 9985));
    expect(of(12n, BASE, COMPUTED)).toBe(COMPUTED);
  });

  test("이용권 밖은 번호가 있어도 이용권 밖이다", async () => {
    const of = await received(ticket(71n, 9985));
    expect(of(11n, BASE, { state: "none", reason: "outside-pass" })).toEqual({ state: "none", reason: "outside-pass" });
  });

  test("번호는 사업자번호의 것이라 다른 계정의 묶음에서 받았어도 같은 값이다", async () => {
    const of = await received(ticket(71n, 9985, { workspaceId: 5n }));
    const value = of(11n, BASE, COMPUTED);
    expect(value.state === "value" && value.value.amount.amount).toBe(canonicalDecimal("898650.00", 2));
  });
});
