import { describe, expect, test } from "bun:test";
import { Temporal, minutes, type Clock } from "@eatbid/domain";
import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "../../application/auction-ledger-reader";
import { CachedAuctionLedgerReader } from "./cached-auction-ledger-reader";

interface Call {
  readonly supplierPartyId: bigint;
  readonly openedFrom: string;
  readonly openedBefore: string;
}

/**
 * 읽은 창을 세는 대역이다. 줄은 창 시작과 창 끝 1초 전 두 줄이라 몫마다 개찰 시각이 다르고, 어느 몫에서 왔는지와 이어 붙인
 * 순서가 결과에서 보인다.
 */
function countingReader(): AuctionLedgerReader & { readonly calls: Call[]; basis: RoundSummaryBasis | null; userStateReads: number } {
  const calls: Call[] = [];
  return {
    calls,
    basis: { buildId: 7n, publicationsAfterBuild: 0, resultsThrough: null },
    userStateReads: 0,
    async roundSummaryBasis() {
      return this.basis;
    },
    async findBySupplier(_snapshot, input) {
      calls.push({
        supplierPartyId: input.supplierPartyId,
        openedFrom: input.openedFrom.toString(),
        openedBefore: input.openedBefore.toString(),
      });
      return [input.openedFrom, input.openedBefore.subtract({ seconds: 1 })].map((openedAt) =>
        ({ supplierPartyId: input.supplierPartyId, openedAt }) as AuctionLedgerFactRecord);
    },
    async findByOrganization() {
      return [];
    },
    async organizationExists() {
      return true;
    },
    async findCodeReferences() {
      return new Map();
    },
    async listPassPeriods() {
      this.userStateReads += 1;
      return [];
    },
  };
}

function movingClock(start: string): Clock & { advance(elapsed: number): void } {
  let instant = Temporal.Instant.from(start);
  return {
    now: () => instant,
    advance(elapsed) {
      instant = instant.add({ milliseconds: elapsed });
    },
  };
}

const snapshot = {} as TransactionHandle;
// 2026-12-10 12:00 KST. 이번 달은 2026-12-01 00:00 KST(= 2026-11-30T15:00Z)부터다.
const NOW = "2026-12-10T03:00:00Z";
const DECEMBER = "2026-11-30T15:00:00Z";
const yearWindow = {
  supplierPartyId: 41n,
  openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"),
  openedBefore: Temporal.Instant.from(NOW),
};

describe("업체 장부의 닫힌 달 재사용", () => {
  test("두 번째 조회는 닫힌 달을 다시 읽지 않고 이번 달만 새로 읽는다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, yearWindow);
    await reader.findBySupplier(snapshot, yearWindow);

    expect(source.calls).toEqual([
      { supplierPartyId: 41n, openedFrom: "2025-12-31T15:00:00Z", openedBefore: DECEMBER },
      { supplierPartyId: 41n, openedFrom: DECEMBER, openedBefore: NOW },
      { supplierPartyId: 41n, openedFrom: DECEMBER, openedBefore: NOW },
    ]);
  });

  test("닫힌 달 줄 뒤에 이번 달 줄을 붙여 창 전체를 개찰 시각 순서로 돌려준다", async () => {
    const reader = new CachedAuctionLedgerReader(countingReader(), movingClock(NOW));

    const facts = await reader.findBySupplier(snapshot, yearWindow);

    expect(facts.map((fact) => fact.openedAt.toString())).toEqual([
      "2025-12-31T15:00:00Z", "2026-11-30T14:59:59Z", DECEMBER, "2026-12-10T02:59:59Z",
    ]);
  });

  test("적중했을 때도 닫힌 달 줄과 새로 읽은 이번 달 줄을 함께 돌려준다", async () => {
    const reader = new CachedAuctionLedgerReader(countingReader(), movingClock(NOW));

    const first = await reader.findBySupplier(snapshot, yearWindow);
    const second = await reader.findBySupplier(snapshot, yearWindow);

    expect(second.map((fact) => fact.openedAt.toString())).toEqual(first.map((fact) => fact.openedAt.toString()));
  });

  test("지난 달까지만 보는 창은 한 해 창과 같은 닫힌 달 몫을 나눠 쓴다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, yearWindow);
    const closedOnly = await reader.findBySupplier(snapshot, { ...yearWindow, openedBefore: Temporal.Instant.from(DECEMBER) });

    expect(source.calls.filter((call) => call.openedBefore === DECEMBER)).toHaveLength(1);
    expect(closedOnly.every((fact) => Temporal.Instant.compare(fact.openedAt, Temporal.Instant.from(DECEMBER)) < 0)).toBe(true);
  });

  test("창 끝을 정한 뒤 달이 넘어가도 창을 넘는 줄을 내지 않는다", async () => {
    // use case가 11월 마지막 순간을 창 끝으로 정했는데 장식자가 시계를 읽을 때는 12월이다.
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(DECEMBER));
    const lastNovember = Temporal.Instant.from("2026-11-30T14:59:59.999Z");

    const facts = await reader.findBySupplier(snapshot, { ...yearWindow, openedBefore: lastNovember });

    expect(source.calls).toEqual([
      { supplierPartyId: 41n, openedFrom: "2025-12-31T15:00:00Z", openedBefore: "2026-11-30T14:59:59.999Z" },
    ]);
    expect(facts.every((fact) => Temporal.Instant.compare(fact.openedAt, lastNovember) < 0)).toBe(true);
  });

  test("넣어 둔 줄은 얼려서 한 호출자가 바꿔도 다음 사람 응답이 달라지지 않는다", async () => {
    const reader = new CachedAuctionLedgerReader(countingReader(), movingClock(NOW));
    const closed = { ...yearWindow, openedBefore: Temporal.Instant.from(DECEMBER) };

    const first = await reader.findBySupplier(snapshot, closed);

    expect(Object.isFrozen(first)).toBe(true);
    expect(() => (first as AuctionLedgerFactRecord[]).reverse()).toThrow();
    expect(Object.isFrozen(first[0])).toBe(true);
  });

  test("업체가 다르면 닫힌 달을 따로 읽고 남의 줄을 돌려주지 않는다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, yearWindow);
    const other = await reader.findBySupplier(snapshot, { ...yearWindow, supplierPartyId: 42n });

    expect(other.every((fact) => fact.supplierPartyId === 42n)).toBe(true);
    expect(source.calls.filter((call) => call.openedBefore === DECEMBER).map((call) => call.supplierPartyId)).toEqual([41n, 42n]);
  });

  test("활성 회차 요약 build가 바뀌면 닫힌 달을 다시 읽는다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, yearWindow);
    source.basis = { buildId: 8n, publicationsAfterBuild: 0, resultsThrough: null };
    await reader.findBySupplier(snapshot, yearWindow);

    expect(source.calls.filter((call) => call.openedBefore === DECEMBER)).toHaveLength(2);
  });

  test("build가 같아도 그 뒤에 새 수집이 발행을 끝내면 닫힌 달을 다시 읽는다(ADR 0139)", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));
    const collected = (publicationsAfterBuild: number, resultsThrough: string) =>
      ({ buildId: 7n, publicationsAfterBuild, resultsThrough: Temporal.Instant.from(resultsThrough) });

    source.basis = collected(1, "2026-12-10T02:00:00Z");
    await reader.findBySupplier(snapshot, yearWindow);
    await reader.findBySupplier(snapshot, yearWindow);
    expect(source.calls.filter((call) => call.openedBefore === DECEMBER)).toHaveLength(1);

    source.basis = collected(2, "2026-12-10T02:12:00Z");
    await reader.findBySupplier(snapshot, yearWindow);
    expect(source.calls.filter((call) => call.openedBefore === DECEMBER)).toHaveLength(2);
  });

  test("수명이 지나면 build가 같아도 닫힌 달을 다시 읽는다", async () => {
    const source = countingReader();
    const clock = movingClock(NOW);
    const reader = new CachedAuctionLedgerReader(source, clock, minutes(15));

    await reader.findBySupplier(snapshot, yearWindow);
    clock.advance(15 * 60 * 1000);
    await reader.findBySupplier(snapshot, yearWindow);

    expect(source.calls.filter((call) => call.openedBefore === DECEMBER)).toHaveLength(2);
  });

  test("활성 build가 없으면 나누지도 넣어 두지도 않는다", async () => {
    const source = countingReader();
    source.basis = null;
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, yearWindow);
    await reader.findBySupplier(snapshot, yearWindow);

    expect(source.calls.map((call) => call.openedBefore)).toEqual([NOW, NOW]);
  });

  test("창이 이번 달 안에서 시작하면 나누지 않고 그대로 읽는다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.findBySupplier(snapshot, { ...yearWindow, openedFrom: Temporal.Instant.from(DECEMBER) });

    expect(source.calls).toEqual([{ supplierPartyId: 41n, openedFrom: DECEMBER, openedBefore: NOW }]);
  });

  test("창 전체가 닫힌 달이면 이번 달을 읽지 않는다", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));
    const closed = { ...yearWindow, openedBefore: Temporal.Instant.from("2026-10-31T15:00:00Z") };

    await reader.findBySupplier(snapshot, closed);
    await reader.findBySupplier(snapshot, closed);

    expect(source.calls).toEqual([
      { supplierPartyId: 41n, openedFrom: "2025-12-31T15:00:00Z", openedBefore: "2026-10-31T15:00:00Z" },
    ]);
  });

  test("이용권 기간은 사용자 상태라 매번 읽는다(#628)", async () => {
    const source = countingReader();
    const reader = new CachedAuctionLedgerReader(source, movingClock(NOW));

    await reader.listPassPeriods(snapshot, 1n);
    await reader.listPassPeriods(snapshot, 1n);

    expect(source.userStateReads).toBe(2);
  });
});
