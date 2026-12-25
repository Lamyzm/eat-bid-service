import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { auction, principal } from "../../../../../fixtures/get-my-bid-board.fixture";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import type { NoticeValueCellRecord } from "../../shared/notice-value/application/notice-value-cells";
import type { NoticeValueRowsInput } from "../../shared/notice-value/application/notice-value-rows";
import { ReceiveAuctionValues, type ReceiveAuctionValuesRecord } from "./receive-auction-values";

const NOW = Temporal.Instant.from("2026-10-12T14:50:00Z");
const value = { kind: "value" } as NoticeValueCellRecord;

/** 값 계산은 `ComputeNoticeValueRows`와 나누기 규칙의 시험이 본다. 여기서는 무엇을 묻고 돌아온 칸을 어떻게 옮기는지만 본다. */
function useCase(options: { readonly open?: boolean; readonly cells?: ReadonlyMap<bigint, NoticeValueCellRecord>; readonly failure?: Error }) {
  const asked: NoticeValueRowsInput[] = [];
  const reader = {
    listOpen: async () => ({ kind: "page", page: { auctions: options.open === false ? [] : [auction({ auctionAttemptId: 1n })], snapshotLineage: null } }),
  } as unknown as OpenAuctionReader;
  const receive = new ReceiveAuctionValues(reader, {
    compute: async (input) => {
      asked.push(input);
      if (options.failure !== undefined) throw options.failure;
      const businesses = [...options.cells ?? []].map(([registeredBusinessId, cell]) => ({ registeredBusinessId, cell }));
      return { rows: [{ auctionAttemptId: 1n, national: { kind: "not-computed" }, businesses, summary: { kind: "none", reason: "not-computed" } }], businesses: [], ledgerEntries: [] };
    },
  }, fixedClock(NOW));
  const run = (businessIds: readonly bigint[]): Promise<ReceiveAuctionValuesRecord> => new EffectRunner().run(receive.execute({ principal, auctionAttemptId: 1n, businessIds }));
  return { asked, run };
}

describe("값 받기 use case(ADR 0147)", () => {
  test("고른 사업장만 한 번씩, 받는 까닭으로 묻는다", async () => {
    const { asked, run } = useCase({ cells: new Map([[7n, value]]) });
    await run([7n, 8n, 7n]);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ workspaceId: 4n, asOf: NOW, businessIds: [7n, 8n], purpose: "receive", shownNational: false, includeValueModels: false });
    expect(asked[0]!.auctions.map((entry) => entry.auctionAttemptId)).toEqual([1n]);
  });

  test("사업장마다 받았는지와 까닭만 돌려주고, 정하지 못한 칸은 다시 누르게 계산 전으로 낸다", async () => {
    const kinds = ["not-received", "not-opened", "not-computed", "floor-rate-excluded", "no-pass", "not-offered"] as const;
    const cells = new Map<bigint, NoticeValueCellRecord>([[1n, value], ...kinds.map((kind, index) => [BigInt(index + 2), { kind }] as const)]);
    const result = await useCase({ cells }).run([...cells.keys()]);
    if (result.state !== "open") throw new Error("열린 공고여야 한다");
    expect(result.businesses.map((business) => business.registeredBusinessId)).toEqual([...cells.keys()]);
    expect(result.businesses.map((business) => business.result)).toEqual([
      "received", "not-computed", "not-computed", "not-computed", "floor-rate-excluded", "no-pass", "not-offered",
    ]);
  });

  test("지금 열린 공고가 아니면 값을 계산하지 않고 그 상태로 답한다", async () => {
    const { asked, run } = useCase({ open: false });
    expect(await run([7n])).toEqual({ state: "not-open" });
    expect(asked).toEqual([]);
  });

  test("남의 사업장은 거절로, 읽기 실패는 의존성 실패로 가른다", async () => {
    await expect(useCase({ failure: new RegisteredBusinessForbidden() }).run([7n])).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    await expect(useCase({ failure: new Error("private connection failure") }).run([7n])).rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});
