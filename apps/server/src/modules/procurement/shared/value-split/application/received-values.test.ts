import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { MemoryValueSplitStore } from "../../../../../../fixtures/account-values.fixture";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import type { LedgerEatbid } from "../../../application/auction-ledger-row";
import { ReceivedValues } from "./received-values";
import type { StoredValueSplitAssignment } from "./value-split-store";

const WORKSPACE = 4n;
const AUCTION = 900n;
const BASE = krw(canonicalDecimal("1000000.00", 2));
const HANDLE = {} as TransactionHandle;
const COMPUTED: LedgerEatbid = {
  state: "value",
  value: { rate: baseRelativeBidRate(canonicalDecimal("89.9000", 4)), amount: krw(canonicalDecimal("899000.00", 2)) },
  modelVersion: "0123456789ab",
};

const business = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: `90000000${registeredBusinessId}`,
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId: registeredBusinessId + 60n },
  location: null,
});

const assignment = (registeredBusinessId: bigint, cell: number, overrides: Partial<StoredValueSplitAssignment> = {}): StoredValueSplitAssignment => ({
  assignmentId: 1n, scope: "account", workspaceId: WORKSPACE, businessNumber: `90000000${registeredBusinessId}`, auctionAttemptId: AUCTION, registeredBusinessId, baseAmount: BASE,
  sequence: 1, floorRate: bidRate(canonicalDecimal("90.000", 3)), cell, amount: krw(canonicalDecimal(`${90 * cell}.00`, 2)), reason: "next", method: "learned",
  methodVersion: "0123456789ab+split-test", basisPeriod: null, basisObservedThrough: null, basisCount: null, basisSupplierPartyId: null,
  expectation: { winRatio: null, firstCell: null, firstWinRatio: null, roundCount: null }, ...overrides,
});

async function received(options: { readonly assignments: readonly StoredValueSplitAssignment[] }) {
  const businesses = [11n, 12n].map(business);
  const store = new MemoryValueSplitStore(new Map(businesses.map((entry) => [entry.registeredBusinessId, entry.businessNumber])));
  store.assignments.push(...options.assignments);
  return new ReceivedValues({ businesses: { list: async () => businesses }, store }).read(HANDLE, { workspaceId: WORKSPACE, auctionAttemptId: AUCTION });
}

describe("마감 전에 받은 eatbid 값", () => {
  test("스위치가 꺼졌으면 따로 계산한 값을 그대로 낸다", async () => {
    const of = await new ReceivedValues(null).read(HANDLE, { workspaceId: WORKSPACE, auctionAttemptId: AUCTION });
    expect(of(11n, BASE, COMPUTED)).toBe(COMPUTED);
  });

  test("배정 기록이 있으면 기록한 배수의 값과 그때의 판을 낸다", async () => {
    const of = await received({ assignments: [assignment(11n, 9985), assignment(12n, 9972, { sequence: 2 })] });
    expect(of(12n, BASE, COMPUTED)).toEqual({
      state: "value",
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.7480", 4)), amount: krw(canonicalDecimal("897480.00", 2)) },
      modelVersion: "0123456789ab+split-test",
    });
    // 따로 계산한 값이 없어도 받은 기록이 있으면 받은 값이다.
    expect(of(11n, BASE, { state: "none", reason: "not-computed" }).state).toBe("value");
  });

  test("공고 전체로 나눠 받은 값은 모델의 값이든 목록의 값이든 같은 판을 낸다", async () => {
    // 판이 다르면 자기 모델의 값을 받지 못했다는 것, 곧 다른 고객이 먼저 받았다는 것이 드러난다(ADR 0147 결정 9).
    const of = await received({ assignments: [
      assignment(11n, 9985, { scope: "notice", reason: "own", methodVersion: "0123456789ab" }),
      assignment(12n, 9972, { scope: "notice", sequence: 2, method: "area-list", methodVersion: "area-list-1" }),
    ] });
    const versions = [11n, 12n].map((id) => { const value = of(id, BASE, COMPUTED); return value.state === "value" ? value.modelVersion : null; });
    expect(versions).toEqual(["notice-split-1", "notice-split-1"]);
  });

  test("기초금액이 바뀐 공고는 받은 배수를 새 기초금액에 곱한다", async () => {
    const of = await received({ assignments: [assignment(11n, 9985)] });
    const value = of(11n, krw(canonicalDecimal("2000000.00", 2)), COMPUTED);
    expect(value.state === "value" && value.value.amount.amount).toBe(canonicalDecimal("1797300.00", 2));
  });

  test("배정받지 않은 사업장은 형제가 받았어도 원래 받을 값을 보인다", async () => {
    const of = await received({ assignments: [assignment(11n, 9985)] });
    expect(of(12n, BASE, COMPUTED)).toBe(COMPUTED);
  });

  test("이용권 밖은 기록이 있어도 이용권 밖이다", async () => {
    const of = await received({ assignments: [assignment(11n, 9985)] });
    expect(of(11n, BASE, { state: "none", reason: "outside-pass" })).toEqual({ state: "none", reason: "outside-pass" });
  });

  test("다른 계정이 받은 값은 이 계정이 받은 값이 아니다", async () => {
    const of = await received({ assignments: [assignment(11n, 9985, { workspaceId: 5n })] });
    expect(of(11n, BASE, COMPUTED)).toBe(COMPUTED);
  });
});
