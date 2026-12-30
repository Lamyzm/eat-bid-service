import { describe, expect, test } from "bun:test";

import { canonicalDecimal, fixedClock, krw, Temporal, type Money } from "@eatbid/domain";
import { maxEnteredAuctions, myEnteredAuctionsV1ResponseSchema } from "@eatbid/contracts";

import { linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../../account/application/account-repository";
import { toMyEnteredAuctionsResponse } from "../presentation/http/entered-auctions.presenter";
import type { EnteredAuctionReader, EnteredAuctionRecord } from "./entered-auction-reader";
import { ENTERED_AUCTION_LIMIT, ListMyEnteredAuctions } from "./list-my-entered-auctions";

type Asked = Parameters<EnteredAuctionReader["listBeforeOpening"]>[1];
const NOW = Temporal.Instant.from("2026-12-24T02:00:00Z");
const observedAt = Temporal.Instant.from("2026-12-24T01:20:00Z");
const won = (amount: string): Money => krw(canonicalDecimal(amount, 2));
const row = (auctionAttemptId: bigint, registeredBusinessIds: readonly bigint[], baseAmount: Money | null = won("1000000.00")): EnteredAuctionRecord => ({
  auctionAttemptId,
  bids: registeredBusinessIds.map((registeredBusinessId) => ({ registeredBusinessId, amount: won("908390.00") })),
  baseAmount,
  observedAt,
});

function subject(businesses: readonly RegisteredBusinessRecord[], rows: readonly EnteredAuctionRecord[], asked: Asked[] = []) {
  return new ListMyEnteredAuctions(
    createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) }),
    { find: async () => ({ kind: "not-found" }), list: async () => businesses },
    { listBeforeOpening: async (_snapshot, input) => { asked.push(input); return rows.slice(0, input.limit); } },
    fixedClock(NOW),
  );
}

const run = (target: ListMyEnteredAuctions, businessIds: readonly bigint[] | null = null) =>
  new EffectRunner().run(target.execute({ workspaceId: 4n, businessIds }));

describe("개찰 전 넣은 공고(listMyEnteredAuctions, #1334)", () => {
  test("계정과 고른 사업장으로 45일 안의 확인을 묻고 넣은 사업장을 등록 순서로 낸다", async () => {
    const asked: Asked[] = [];
    // 원본 업체로 이어지지 않은 사업장(105)도 확장 관측은 있을 수 있어 함께 묻는다.
    const unobserved: RegisteredBusinessRecord = { ...linked(105n), supplier: { kind: "unobserved" } };
    const wire = toMyEnteredAuctionsResponse(await run(subject([linked(102n), unobserved, linked(101n)], [row(8101n, [101n, 102n, 105n])], asked)), false);
    expect(asked).toEqual([{
      workspaceId: 4n,
      registeredBusinessIds: [102n, 105n, 101n],
      asOf: NOW,
      observedFrom: Temporal.Instant.from("2026-11-09T02:00:00Z"),
      limit: ENTERED_AUCTION_LIMIT + 1,
    }]);
    expect(wire).toEqual({
      auctions: [{ auctionId: "8101", businessIds: ["102", "105", "101"], observedAt: "2026-12-24T01:20:00Z" }],
      truncated: false,
      meta: { asOf: "2026-12-24T02:00:00Z" },
    });
    expect(myEnteredAuctionsV1ResponseSchema.parse(wire)).toEqual(wire);
  });

  test("넣은 금액은 물은 화면에만 싣고 기초금액 대비 %를 장부와 같은 식으로 낸다(#1546)", async () => {
    const rows = [row(8101n, [101n, 102n]), row(8102n, [101n], null)];
    const wire = toMyEnteredAuctionsResponse(await run(subject([linked(102n), linked(101n)], rows)), true);
    const amount = { amount: "908390.00", currency: "KRW" as const };
    const rate = { value: "90.8390", unit: "percentage-points" as const };
    expect(wire.auctions.map((auction) => auction.amounts)).toEqual([
      // 사업장 순서는 `businessIds`와 같다.
      [{ businessId: "102", amount, rate }, { businessId: "101", amount, rate }],
      // 기초금액을 아직 관측하지 못한 공고다. 금액은 남고 %는 모른다.
      [{ businessId: "101", amount, rate: null }],
    ]);
    expect(myEnteredAuctionsV1ResponseSchema.parse(wire)).toEqual(wire);
  });

  test("남의 사업장 id를 고르면 사실을 읽기 전에 403이다", async () => {
    const asked: Asked[] = [];
    await expect(run(subject([linked(101n)], [row(8101n, [101n])], asked), [101n, 999n])).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(asked).toEqual([]);
  });

  test("상한을 넘으면 앞에서부터 상한만큼 싣고 잘렸다고 말한다", async () => {
    expect(ENTERED_AUCTION_LIMIT).toBe(maxEnteredAuctions);
    const rows = Array.from({ length: ENTERED_AUCTION_LIMIT + 5 }, (_, index) => row(BigInt(9_000 - index), [101n]));
    const cut = await run(subject([linked(101n)], rows));
    expect(cut.truncated).toBe(true);
    expect(cut.auctions).toHaveLength(ENTERED_AUCTION_LIMIT);
    expect(cut.auctions[0]?.auctionAttemptId).toBe(9_000n);
    const exact = await run(subject([linked(101n)], rows.slice(0, ENTERED_AUCTION_LIMIT)));
    expect(exact.truncated).toBe(false);
    expect(exact.auctions).toHaveLength(ENTERED_AUCTION_LIMIT);
  });
});
