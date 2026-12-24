import { describe, expect, test } from "bun:test";

import { fixedClock, Temporal } from "@eatbid/domain";
import { myBidHistorySummaryV1ResponseSchema } from "@eatbid/contracts";

import { area, linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { toMyBidHistorySummaryResponse } from "../presentation/http/bid-history-summary.presenter";
import type { BidHistoryReader, BidHistoryRecord, BidHistoryTallyRecord } from "./bid-history-reader";
import { bidHistoryWindow, SummarizeMyBidHistory } from "./summarize-my-bid-history";

type Asked = Parameters<BidHistoryReader["tally"]>[1];

const NOW = Temporal.Instant.from("2026-12-24T03:00:00Z");
const unobserved = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId),
  supplier: { kind: "unobserved" },
});
const tally = (noticeCount: number): BidHistoryTallyRecord => ({
  noticeCount,
  areas: [{ area: area(15653n, "경남/김해시"), count: noticeCount }],
  unknownAreaCount: 0,
  items: [{ itemCodeValueId: 9001n, item: "육류", count: noticeCount - 1 }],
  emptyItemCount: 1,
  unknownItemCount: 0,
});
const NO_LINEAGE = { firmRoundLineage: null, eligibilityRoundLineage: null, roundSummaryLineage: null };
const NOTHING = { noticeCount: 0, areas: [], unknownAreaCount: 0, items: [], emptyItemCount: 0, unknownItemCount: 0 };

function subject(
  businesses: readonly RegisteredBusinessRecord[],
  answer: BidHistoryRecord["tallies"] | Error,
  asked: Asked[] = [],
) {
  return new SummarizeMyBidHistory(
    createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) }),
    { find: async () => ({ kind: "not-found" }), list: async () => businesses },
    {
      tally: async (_snapshot, input) => {
        asked.push(input);
        if (answer instanceof Error) throw answer;
        return { tallies: answer, ...NO_LINEAGE };
      },
    },
    fixedClock(NOW),
  );
}

const run = (target: SummarizeMyBidHistory, businessIds: readonly bigint[] | null = null) =>
  new EffectRunner().run(target.execute({ workspaceId: 4n, businessIds }));

describe("지난 1년 넣은 공고 요약(summarizeMyBidHistory, #1325)", () => {
  test("합친 수는 업체마다의 수를 더하지 않고 읽은 값을 쓰며, 기록이 없거나 이어지지 않은 사업장도 까닭과 함께 싣는다", async () => {
    const asked: Asked[] = [];
    const record = await run(subject(
      [linked(101n), linked(102n), linked(103n), unobserved(105n)],
      { total: tally(5), bySupplierParty: new Map([[101n, tally(4)], [102n, tally(3)]]) },
      asked,
    ));
    expect(asked).toEqual([{
      supplierPartyIds: [101n, 102n, 103n],
      openedFrom: Temporal.Instant.from("2025-12-24T15:00:00Z"),
      openedBefore: NOW,
    }]);
    const wire = myBidHistorySummaryV1ResponseSchema.parse(toMyBidHistorySummaryResponse(record));
    expect(wire.total).toEqual({
      state: "counted",
      noticeCount: 5,
      areas: [{ area: { codeValueId: "15653", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, count: 5 }],
      unknownAreaCount: 0,
      items: [{ itemCodeValueId: "9001", item: "육류", count: 4 }],
      emptyItemCount: 1,
      unknownItemCount: 0,
    });
    expect(wire.businesses.map((business) => [business.businessId, business.state, business.noticeCount])).toEqual([
      ["101", "counted", 4],
      ["102", "counted", 3],
      ["103", "no-bids", 0],
      ["105", "not-linked", 0],
    ]);
    expect(wire.businesses[2]).toEqual({ businessId: "103", state: "no-bids", ...NOTHING });
    expect(wire.window).toEqual({ openedFrom: "2025-12-24T15:00:00Z", openedBefore: "2026-12-24T03:00:00Z" });
  });

  test("이어진 사업장이 하나도 없으면 합친 수도 알 수 없다고 말하고, 이어졌지만 넣은 공고가 없으면 기록이 없다고 말한다", async () => {
    const none = { total: null, bySupplierParty: new Map() };
    expect((await run(subject([], none))).total).toEqual({ state: "not-linked" });
    expect((await run(subject([unobserved(105n)], none))).total).toEqual({ state: "not-linked" });
    expect((await run(subject([linked(101n), unobserved(105n)], none))).total).toEqual({ state: "no-bids" });
  });

  test("근거 mart가 아직 없으면 이어진 사업장은 계산 전이고 이어지지 않은 사업장은 그대로 이어지지 않음이다", async () => {
    const record = await run(subject([linked(101n), unobserved(105n)], null));
    expect(record.total).toEqual({ state: "not-computed" });
    expect(record.businesses.map((business) => business.outcome.state)).toEqual(["not-computed", "not-linked"]);
  });

  test("고른 사업장만 세고, 남의 사업장 id가 섞이면 사실을 읽기 전에 403이다", async () => {
    const asked: Asked[] = [];
    const none = { total: null, bySupplierParty: new Map() };
    const chosen = await run(subject([linked(101n), linked(102n)], none, asked), [102n]);
    expect(asked.map((input) => input.supplierPartyIds)).toEqual([[102n]]);
    expect(chosen.businesses.map((business) => business.registeredBusinessId)).toEqual([102n]);

    const refused: Asked[] = [];
    await expect(run(subject([linked(101n)], none, refused), [101n, 999n])).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(refused).toEqual([]);
  });

  test("저장소가 응답하지 못하면 의존성 실패로 닫는다", async () => {
    await expect(run(subject([linked(101n)], new Error("connection reset")))).rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});

describe("지난 1년 창의 경계(bidHistoryWindow)", () => {
  test("시작은 UTC가 아니라 KST 오늘에서 열두 달 거슬러 간 날의 다음 날 0시다", () => {
    const from = (now: string) => bidHistoryWindow(Temporal.Instant.from(now)).openedFrom.toString();
    expect(from("2026-12-24T14:59:59Z")).toBe("2025-12-24T15:00:00Z");
    expect(from("2026-12-24T15:00:00Z")).toBe("2025-12-25T15:00:00Z");
  });

  test("윤일에서 거슬러 가면 없는 날짜를 2월 말일로 맞춘다", () => {
    expect(bidHistoryWindow(Temporal.Instant.from("2028-02-29T03:00:00Z")).openedFrom.toString()).toBe("2027-02-28T15:00:00Z");
  });
});
