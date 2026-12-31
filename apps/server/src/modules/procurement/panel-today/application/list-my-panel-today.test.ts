import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS, maxPanelTodayNotices, myPanelTodayV1ResponseSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { auction } from "../../../../../fixtures/get-my-bid-board.fixture";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { ListOpenAuctionsInput } from "../../application/list-open-auctions";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { toMyPanelTodayResponse } from "../presentation/http/panel-today.presenter";
import { ListMyPanelToday, type PanelTodayPorts } from "./list-my-panel-today";

const area = (codeValueId: bigint, code: string) => ({ codeValueId, code, scheme: "eat:eligibility-area", label: null });
const [item] = AUCTION_ITEM_ATOMS;
type History = Effect.Success<ReturnType<PanelTodayPorts["history"]["execute"]>>;
const COUNTED: History["total"] = { state: "counted", tally: { areas: [{ area: area(1n, "38010") }], items: [{ item }] } };

function harness(options: {
  readonly now?: string;
  readonly total?: History["total"];
  readonly auctions?: readonly OpenAuctionRecord[];
  readonly sampleCount?: number;
  readonly failAreas?: boolean;
} = {}) {
  const asked: ListOpenAuctionsInput[] = [];
  const accounts: object[] = [];
  const asOf = Temporal.Instant.from(options.now ?? "2026-12-31T00:10:00Z");
  const auctions = options.auctions ?? [];
  const subject = new ListMyPanelToday({
    history: {
      execute: (input) => {
        accounts.push(input);
        return Effect.succeed({ calculationVersion: "bid-history-1", firmRoundLineage: null, total: options.total ?? COUNTED });
      },
    },
    entered: {
      execute: (input) => {
        accounts.push(input);
        return Effect.succeed({ auctions: [{ auctionAttemptId: 7n, bids: [{ registeredBusinessId: 41n }, { registeredBusinessId: 42n }] }] });
      },
    },
    areas: {
      listAreas: async () => {
        if (options.failAreas === true) throw new Error("offline");
        return { scheme: "eat:eligibility-area", groups: [{ all: area(100n, "38000"), parts: [] }, { all: area(200n, "26000"), parts: [] }], areaCount: 2, unlabeledAreaCount: 2 };
      },
    },
    notices: {
      execute: (input) => {
        asked.push(input);
        return Effect.succeed({
          query: { ...input, asOf },
          page: {
            auctions, nextCursor: null, sampleCount: options.sampleCount ?? auctions.length,
            eligibilityMatchedCount: auctions.length, eligibilityUnobservedCount: 0, snapshotLineage: null, orgSummaryLineage: null,
          },
        });
      },
    },
    clock: fixedClock(asOf),
  });
  return { run: () => new EffectRunner().run(subject.execute({ workspaceId: 4n })), asked, accounts };
}

describe("확장 패널의 오늘 넣을 공고", () => {
  test("계정의 사업장 전부로 이력과 넣은 공고를 묻는다", async () => {
    const { run, accounts } = harness();
    await run();
    expect(accounts).toEqual([{ workspaceId: 4n, businessIds: null }, { workspaceId: 4n, businessIds: null }]);
  });

  test("최근 넣은 지역과 품목으로 오늘 마감할 공고만 묻는다", async () => {
    const { run, asked } = harness();
    await run();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      closesOnKst: "2026-12-31",
      eligibilityAreaCodeValueIds: [1n, 100n],
      excludeUnknownEligibility: true,
      itemAtoms: [item],
      includeUnknownItem: true,
      limit: maxPanelTodayNotices,
      cursor: null,
    });
  });

  test("오늘은 한국 날짜로 정한다", async () => {
    const { run, asked } = harness({ now: "2026-12-30T15:00:00Z" });
    expect((await run()).day).toBe("2026-12-31" as never);
    expect(asked[0]!.closesOnKst).toBe("2026-12-31");
  });

  test("넣은 기록이 없거나 세지 못한 계정은 거르지 않는다", async () => {
    for (const state of ["no-bids", "not-linked", "not-computed"] as const) {
      const { run, asked } = harness({ total: { state } });
      await run();
      expect(asked[0]).toMatchObject({ eligibilityAreaCodeValueIds: null, excludeUnknownEligibility: false, itemAtoms: null, includeUnknownItem: false });
    }
  });

  test("공고마다 넣은 사업장을 붙이고 싣지 못한 공고까지 센 수를 함께 낸다", async () => {
    const closesAt = Temporal.Instant.from("2026-12-31T01:00:00Z");
    const auctions = [auction({ auctionAttemptId: 7n, closesAt }), auction({ auctionAttemptId: 8n, closesAt, organization: null, itemLabel: null, floorRate: null })];
    const response = myPanelTodayV1ResponseSchema.parse(toMyPanelTodayResponse(await harness({ auctions, sampleCount: 140 }).run()));
    expect(response).toMatchObject({
      day: "2026-12-31",
      total: 140,
      notices: [
        { auctionId: "7", closesAt: "2026-12-31T01:00:00Z", enteredBusinessIds: ["41", "42"] },
        { auctionId: "8", organizationLabel: null, itemLabel: null, floorRate: null, enteredBusinessIds: [] },
      ],
      meta: { calculationVersion: "panel-today-1+bid-history-1" },
    });
  });

  test("지역 목록을 읽지 못하면 전국으로 넓히지 않고 실패한다", async () => {
    const { run, asked } = harness({ failAreas: true });
    await expect(run()).rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
    expect(asked).toEqual([]);
  });
});
