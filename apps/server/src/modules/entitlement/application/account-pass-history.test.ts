import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { cutSeatEnds, extendedSeatEnds, lastHeldSeats, remainingEndAfterCancel } from "./account-pass-history";
import type { AccountPassHistory, StoredAccountPass, StoredSeat } from "./account-pass-store";

const at = (text: string) => Temporal.Instant.from(text);

function pass(id: bigint, startsAt: string, endsAt: string, canceled = false): StoredAccountPass {
  return {
    accountPassId: id,
    startsAt: at(startsAt),
    endsAt: at(endsAt),
    reason: "payment",
    payerName: null,
    memo: null,
    requestId: null,
    createdAt: at(startsAt),
    createdByPrincipalId: 1n,
    canceledAt: canceled ? at(startsAt) : null,
  };
}

function seat(id: bigint, region: bigint, startsAt: string, endsAt: string): StoredSeat {
  return {
    marketSeatId: id,
    regionCodeValueId: region,
    itemCodeValueId: 21n,
    item: { kind: "atom", atom: "육류" },
    region: { code: String(region), label: null },
    startsAt: at(startsAt),
    endsAt: at(endsAt),
  };
}

function history(passes: readonly StoredAccountPass[]): AccountPassHistory {
  return { workspaceId: 4n, passes, events: [] };
}

describe("이용권을 따라가는 자리 끝 규칙", () => {
  const now = at("2026-12-11T04:00:00Z");

  test("취소는 자리 끝을 남는 이용권의 끝까지로 줄이기만 하고, 남는 줄이 없으면 시작 시각으로 비운다", () => {
    const passes = history([pass(1n, "2026-11-11T04:00:00Z", "2027-01-10T15:00:00Z"), pass(2n, "2027-01-10T15:00:00Z", "2027-04-10T15:00:00Z")]);
    const seats = [seat(10n, 1n, "2026-11-11T04:00:00Z", "2027-04-10T15:00:00Z")];
    const remaining = remainingEndAfterCancel(passes, 2n);
    expect(remaining).toEqual(at("2027-01-10T15:00:00Z"));
    expect(cutSeatEnds(seats, now, remaining)).toEqual([
      { marketSeatId: 10n, previousEndsAt: at("2027-04-10T15:00:00Z"), nextEndsAt: at("2027-01-10T15:00:00Z") },
    ]);

    const today = [seat(11n, 1n, "2026-12-11T04:00:00Z", "2027-01-10T15:00:00Z")];
    expect(remainingEndAfterCancel(history([pass(3n, "2026-12-11T04:00:00Z", "2027-01-10T15:00:00Z")]), 3n)).toBeNull();
    expect(cutSeatEnds(today, now, null)).toEqual([
      { marketSeatId: 11n, previousEndsAt: at("2027-01-10T15:00:00Z"), nextEndsAt: at("2026-12-11T04:00:00Z") },
    ]);
  });

  test("해지·취소는 이미 빼기로 더 일찍 잘린 줄과 지난 기간의 줄을 건드리지 않는다", () => {
    const removedEarlier = seat(12n, 1n, "2026-11-11T04:00:00Z", "2026-12-20T00:00:00Z");
    const pastPeriod = seat(13n, 2n, "2026-08-01T00:00:00Z", "2026-09-01T00:00:00Z");
    expect(cutSeatEnds([removedEarlier, pastPeriod], now, at("2027-01-01T00:00:00Z"))).toEqual([]);
    expect(cutSeatEnds([pastPeriod], now, null)).toEqual([]);
  });

  test("연장은 살아 있는 줄만 새 끝까지 늘린다", () => {
    const live = seat(14n, 1n, "2026-11-11T04:00:00Z", "2027-01-10T15:00:00Z");
    const removed = seat(15n, 2n, "2026-11-11T04:00:00Z", "2026-12-01T00:00:00Z");
    expect(extendedSeatEnds([live, removed], now, at("2027-04-10T15:00:00Z"))).toEqual([
      { marketSeatId: 14n, previousEndsAt: at("2027-01-10T15:00:00Z"), nextEndsAt: at("2027-04-10T15:00:00Z") },
    ]);
  });

  test("끝난 고객의 지난 자리는 마지막 이용권 끝에 함께 끝난 줄이고, 도중에 뺀 자리와 취소한 줄은 들지 않는다", () => {
    const passes = history([
      pass(1n, "2026-08-01T00:00:00Z", "2026-11-01T00:00:00Z"),
      pass(2n, "2026-11-01T00:00:00Z", "2026-12-01T00:00:00Z", true),
    ]);
    const kept = seat(16n, 1n, "2026-08-01T00:00:00Z", "2026-11-01T00:00:00Z");
    const removedMidway = seat(17n, 2n, "2026-08-01T00:00:00Z", "2026-09-15T00:00:00Z");
    const emptied = seat(18n, 3n, "2026-11-01T00:00:00Z", "2026-11-01T00:00:00Z");
    expect(lastHeldSeats(passes, [kept, removedMidway, emptied])).toEqual([
      { regionCodeValueId: 1n, itemCodeValueId: 21n, item: { kind: "atom", atom: "육류" } },
    ]);
    expect(lastHeldSeats(history([]), [kept])).toEqual([]);
  });
});
