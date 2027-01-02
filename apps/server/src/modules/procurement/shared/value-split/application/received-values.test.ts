import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { directSnapshot, pastTicketOf } from "../../../../../../fixtures/past-splits.fixture";
import { MemoryTicketStore } from "../../../../../../fixtures/ticket-values.fixture";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import { ReceivedValues } from "./received-values";
import type { StoredTicket } from "./ticket-store";

const WORKSPACE = 4n;
const AUCTION = 900n;
const BASE = krw(canonicalDecimal("1000000.00", 2));
const rateOf = (text: string) => baseRelativeBidRate(canonicalDecimal(text, 4));

/** 사업장 번호가 11이면 사업자번호는 9000000071이다. 13은 업체로 이어지지 않았다. */
const business = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: `90000000${registeredBusinessId + 60n}`,
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: registeredBusinessId === 13n ? { kind: "unobserved" } : { kind: "linked", supplierPartyId: registeredBusinessId + 60n },
  location: null,
});

const ticket = (party: bigint, cell: number, overrides: Partial<StoredTicket> = {}) => pastTicketOf(AUCTION, party, cell, 1, { baseAmount: BASE, ...overrides });

async function received(...tickets: readonly StoredTicket[]) {
  const store = new MemoryTicketStore([]);
  store.tickets.push(...tickets);
  const values = new ReceivedValues({ snapshot: directSnapshot, businesses: { list: async () => [11n, 12n, 13n].map(business) }, tickets: store });
  return values.read({ workspaceId: WORKSPACE, auctionAttemptId: AUCTION, baseAmount: BASE });
}

describe("공고 하나에서 사업장이 받은 번호의 값", () => {
  test("번호를 받은 사업장은 그 배수의 값과 방식이고, 업체로 이어지지 않은 사업장도 같다", async () => {
    const values = await received(ticket(71n, 9985), ticket(73n, 9972, { sequence: 2, method: "national-rule" }));
    expect(values.of(11n)).toEqual({ method: "learned", baseRelativeRate: rateOf("89.8650") });
    expect(values.of(13n)).toEqual({ method: "national-rule", baseRelativeRate: rateOf("89.7480") });
    expect(values.all).toEqual([values.of(11n)!, values.of(13n)!]);
  });

  test("번호를 받지 않은 사업장은 형제가 받았어도 없다", async () => {
    expect((await received(ticket(71n, 9985))).of(12n)).toBeUndefined();
  });

  test("기초금액이 바뀐 공고는 바뀌기 전에 받은 배수의 값이다", async () => {
    const earlier = krw(canonicalDecimal("2000000.00", 2));
    expect((await received(ticket(71n, 9985, { baseAmount: earlier }))).of(11n)?.baseRelativeRate).toBe(rateOf("89.8650"));
  });

  test("번호는 사업자번호의 것이라 다른 계정에서 받았어도 같은 값이다", async () => {
    expect((await received(ticket(71n, 9985, { workspaceId: 5n }))).of(11n)?.baseRelativeRate).toBe(rateOf("89.8650"));
  });
});
