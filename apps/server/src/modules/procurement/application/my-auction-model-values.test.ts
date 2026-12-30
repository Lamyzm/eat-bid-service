import { describe, expect, test } from "bun:test";
import { myAuctionModelValuesV1ResponseSchema } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth } from "../domain/kst-month";
import { toMyAuctionModelValuesResponse } from "../presentation/http/my-auction-model-values.presenter";
import type { SelectableValueModel } from "../domain/value-model-selection";
import type { FirmReplayRecord, ReplayRoundRecord, ReplayValueReader } from "./auction-ledger-replay";
import { replayModelValueOf, type NationalRuleRoundReader, type NationalRuleRoundRecord } from "./auction-model-value-cells";
import { ProcurementDependencyUnavailable } from "./failures";
import { GetMyAuctionModelValues } from "./my-auction-model-values";
import { GetMyAuctionReplayValues, type ReplayAuctionFactReader, type ReplayAuctionFactRecord } from "./my-auction-replay-values";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
const NOW = Temporal.Instant.from("2026-12-08T03:00:00Z");
const BUILD = { buildId: 5441n, computedAt: Temporal.Instant.from("2026-12-08T02:55:00Z") };
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const pct = (value: string) => baseRelativeBidRate(canonicalDecimal(value, 4));

const linked = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

const fact = (auctionAttemptId: bigint, overrides: Partial<ReplayAuctionFactRecord> = {}): ReplayAuctionFactRecord => ({
  auctionAttemptId,
  openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
  floorRate: NINETY,
  baseAmount: krw(canonicalDecimal("10000000.00", 2)),
  ...overrides,
});

const round = (modelId: SelectableValueModel, multiple: number, won = false, inSample = false): ReplayRoundRecord => ({
  modelId,
  multipleTenThousandths: multiple,
  won,
  inSample,
});

/**
 * 업체 7701의 재생 재료다. 5~10월 성적은 V6가 달마다 5건으로 1등이라 11월 선정은 V6다. 12월 창(6~11월)에는 11월 성적이 없어 기록이 적어
 * 전국 1등(K2)이다. 공고 1은 세 방식 줄이 다 있고, 공고 2는 V6 줄이 없어 eatbid 추천이 B0로 내려간다. 공고 5는 이 업체가 넣지 않았다.
 */
const firm: FirmReplayRecord = {
  months: ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].flatMap((month) =>
    (["k2", "v6", "b0"] as const).map((modelId) => ({ month, modelId, replayWins: modelId === "v6" ? 5 : 0, auctionCount: 30 }))),
  rounds: new Map([
    [1n, new Map([["k2", round("k2", 9913, false, true)], ["v6", round("v6", 9925, true)], ["b0", round("b0", 9940)]])],
    [2n, new Map([["k2", round("k2", 9913)], ["b0", round("b0", 9940)]])],
  ]),
};

const facts = [
  fact(1n),
  fact(2n),
  fact(3n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
  fact(4n, { openedAt: null }),
  fact(5n),
  fact(6n, { openedAt: Temporal.Instant.from("2025-12-10T05:00:00Z") }),
  fact(7n),
  fact(8n),
];

const DEADLINE = Temporal.Instant.from("2026-11-04T01:00:00Z");
/**
 * 전국 규칙 재료다. 공고 1·2·5·6은 마감 1시간 전까지 5곳(대역 2~9곳, 1순위 배수 1.0040), 공고 7은 1곳(대역 아래), 공고 8은 명단 시각을 모른다.
 */
const rules: readonly NationalRuleRoundRecord[] = [
  { auctionAttemptId: 1n, deadlineAt: DEADLINE, bidsBeforeCutoff: 5 },
  { auctionAttemptId: 2n, deadlineAt: DEADLINE, bidsBeforeCutoff: 12 },
  { auctionAttemptId: 5n, deadlineAt: DEADLINE, bidsBeforeCutoff: 5 },
  { auctionAttemptId: 6n, deadlineAt: DEADLINE, bidsBeforeCutoff: 5 },
  { auctionAttemptId: 7n, deadlineAt: DEADLINE, bidsBeforeCutoff: 1 },
  { auctionAttemptId: 8n, deadlineAt: DEADLINE, bidsBeforeCutoff: null },
];

function harness(options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly replay?: ReplayValueReader | null;
} = {}) {
  const calls = {
    facts: [] as (readonly bigint[])[],
    rules: [] as (readonly bigint[])[],
    replay: [] as { supplierPartyIds: readonly bigint[]; auctionAttemptIds: readonly bigint[] }[],
  };
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "found", business: linked(3n, 7701n) }),
    list: async () => options.businesses ?? [linked(3n, 7701n), linked(5n, 7702n)],
  };
  const factReader: ReplayAuctionFactReader = {
    find: async (_snapshot, ids) => {
      calls.facts.push(ids);
      return { roundSummaryBuildId: 601n, rounds: facts.filter((row) => ids.includes(row.auctionAttemptId)) };
    },
  };
  const ruleReader: NationalRuleRoundReader = {
    find: async (_snapshot, ids) => {
      calls.rules.push(ids);
      return rules.filter((row) => ids.includes(row.auctionAttemptId));
    },
  };
  const replay: ReplayValueReader | null = options.replay === undefined
    ? {
      read: async (input) => {
        calls.replay.push(input);
        return { build: BUILD, byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, firm]] : []) };
      },
    }
    : options.replay;
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const useCase = new GetMyAuctionModelValues(snapshot, businesses, factReader, ruleReader, new AccountReplayValues(replay), fixedClock(NOW));
  const run = (registeredBusinessIds: readonly bigint[], auctionAttemptIds: readonly bigint[], modelIds: readonly string[] | null = null) =>
    Effect.runPromise(Effect.match(useCase.execute({ workspaceId: WORKSPACE, query: { registeredBusinessIds, auctionAttemptIds, modelIds } }), {
      onFailure: (left) => ({ _tag: "Left" as const, left }),
      onSuccess: (right) => ({ _tag: "Right" as const, right }),
    }));
  return { calls, run, businesses, factReader, replay };
}

async function success(result: Awaited<ReturnType<ReturnType<typeof harness>["run"]>>) {
  if (result._tag !== "Right") throw new Error("성공해야 한다");
  return result.right;
}

describe("고른 사업장들의 방식별 지난 값", () => {
  test("재생 결과(won·belowFloor)는 include=replay-outcome을 물은 응답에만 싣는다(#1241)", async () => {
    const { run } = harness();
    const result = await success(await run([3n], [1n], ["v6"]));

    const asked = myAuctionModelValuesV1ResponseSchema.parse(toMyAuctionModelValuesResponse(result, { replayOutcome: true }));
    expect(asked.businesses[0]?.rows[0]?.models[0]).toMatchObject({ modelId: "v6", state: "value", won: true, belowFloor: null });
    const plain = myAuctionModelValuesV1ResponseSchema.parse(toMyAuctionModelValuesResponse(result));
    expect(Object.keys(plain.businesses[0]?.rows[0]?.models[0] ?? {})).toEqual(["modelId", "state", "rate", "inSample"]);
  });

  test("방식 값이 하한 아래인지는 예정가격으로 옮긴 실제 하한과 견주고 예정가격을 모르면 모른다(#1241)", () => {
    const opened = Temporal.Instant.from("2026-11-05T05:00:00Z");
    // K2 배수 0.9913 → 89.2170%. 예정가격이 기초금액과 같으면 하한은 90.0000%라 아래, 98%면 88.2000%라 위다.
    const at = (planned: string | null) => replayModelValueOf(
      { ...fact(1n, { plannedAmount: planned === null ? null : krw(canonicalDecimal(planned, 2)) }), openedAt: opened },
      firm,
      "k2",
    );
    expect(at("10000000.00")).toMatchObject({ state: "value", won: false, belowFloor: true });
    expect(at("9800000.00")).toMatchObject({ state: "value", belowFloor: false });
    expect(at(null)).toMatchObject({ state: "value", belowFloor: null });
  });

  test("물은 사업장·공고 순서대로 방식마다 재생 줄의 값, 줄 없는 공고는 계산 전, 88% 공고는 드리지 않는 값이다", async () => {
    const { run } = harness();

    const result = await success(await run([3n], [2n, 1n, 3n, 4n, 5n, 99n]));

    expect(result.modelIds).toEqual(["k2", "v6", "b0", "national"]);
    const [business] = result.businesses;
    expect(business?.rows.map((row) => row.auctionAttemptId)).toEqual([2n, 1n, 3n, 4n, 5n, 99n]);
    // 공고 1: K2 90 × 0.9913 = 89.2170%(표본 안), V6 90 × 0.9925 = 89.3250%, B0 90 × 0.9940 = 89.4600%. 전국 규칙 5곳 → 90 × 1.0040 = 90.3600%.
    expect(business?.rows[1]?.models).toEqual([
      // 재생 낙찰은 재생 줄의 결과다. 예정가격을 읽지 않은 회차라 하한 아래인지는 모른다(null). 전국 규칙은 재생 결과가 없다.
      { modelId: "k2", value: { state: "value", rate: pct("89.2170"), inSample: true, won: false, belowFloor: null } },
      { modelId: "v6", value: { state: "value", rate: pct("89.3250"), inSample: false, won: true, belowFloor: null } },
      { modelId: "b0", value: { state: "value", rate: pct("89.4600"), inSample: false, won: false, belowFloor: null } },
      { modelId: "national", value: { state: "value", rate: pct("90.3600"), inSample: false, won: null, belowFloor: null } },
    ]);
    // 공고 2: V6 줄이 없다. 전국 규칙 12곳 → 대역 10~19곳 1순위 0.9925 → 89.3250%.
    expect(business?.rows[0]?.models.map((model) => model.value)).toEqual([
      { state: "value", rate: pct("89.2170"), inSample: false, won: false, belowFloor: null },
      { state: "none", reason: "not-computed" },
      { state: "value", rate: pct("89.4600"), inSample: false, won: false, belowFloor: null },
      { state: "value", rate: pct("89.3250"), inSample: false, won: null, belowFloor: null },
    ]);
    // 공고 3(88%)은 모든 방식이 드리지 않는 값이다. 공고 4(개찰 전)·99(요약에 없음)는 지난 값이 없다.
    expect(business?.rows[2]?.models.map((model) => model.value)).toEqual(Array(4).fill({ state: "none", reason: "not-offered" }));
    expect(business?.rows[3]?.models.map((model) => model.value)).toEqual(Array(4).fill({ state: "none", reason: "not-computed" }));
    expect(business?.rows[5]?.models.map((model) => model.value)).toEqual(Array(4).fill({ state: "none", reason: "not-computed" }));
    // 공고 5: 이 업체가 넣지 않은 회차라 재생 줄이 없다. 업체를 보지 않는 전국 규칙만 값이 있다.
    expect(business?.rows[4]?.models.map((model) => model.value.state)).toEqual(["none", "none", "none", "value"]);
    expect(business?.replayedAuctions).toBe(2);
    const nov = kstMonth("2026-11");
    expect(business?.rows.map((row) => row.openedMonth)).toEqual([nov, nov, nov, null, nov, null]);
    expect(result.replayBuild).toEqual(BUILD);
    expect(result.roundSummaryBuildId).toBe(601n);
    expect(result.selectionRuleVersion).toBe("sel-2026-12-16");
    expect(result.nationalRuleVersion).toBe("2026-10-10");
  });

  test("eatbid 추천 값은 사업장마다 getMyAuctionReplayValues와 같은 값이다", async () => {
    const { run, businesses, factReader, replay } = harness();
    const ids = [1n, 2n, 3n, 4n, 5n, 99n];
    const single = new GetMyAuctionReplayValues(createUnitOfWork({ transaction: (work) => work({} as never) }), businesses, factReader, new AccountReplayValues(replay!), fixedClock(NOW));

    const result = await success(await run([3n, 5n], ids));

    for (const business of result.businesses) {
      const one = await Effect.runPromise(single.execute({
        workspaceId: WORKSPACE,
        query: { registeredBusinessId: business.registeredBusinessId, auctionAttemptIds: ids },
      }));
      expect(business.rows.map((row) => row.replay)).toEqual(one.values.map((value) => value.replay));
    }
    // 7701 공고 1은 11월 선정 V6 값(재생 낙찰), 공고 2는 V6 줄이 없어 B0다. 7702는 성적이 없어 모두 계산 전이다.
    expect(result.businesses[0]?.rows.slice(0, 2).map((row) => row.replay.state === "value" ? row.replay.modelId : row.replay.reason))
      .toEqual(["v6", "b0"]);
    expect(result.businesses[1]?.rows.map((row) => row.replay.state)).toEqual(["none", "none", "none", "none", "none", "none"]);
  });

  test("선정은 물은 회차의 개찰 달과 산출 달마다 내고, 성적이 없는 업체는 기록이 적어 전국 1등이다", async () => {
    const { run } = harness();

    const result = await success(await run([3n, 5n], [1n, 6n]));

    expect(result.businesses[0]?.selections).toEqual([
      { month: kstMonth("2025-12"), modelId: "k2", reason: "few-records" },
      { month: kstMonth("2026-11"), modelId: "v6", reason: "leader" },
      { month: kstMonth("2026-12"), modelId: "k2", reason: "few-records" },
    ]);
    expect(result.businesses[1]?.selections.map((selection) => selection.reason)).toEqual(["few-records", "few-records", "few-records"]);
  });

  test("전국 규칙은 하한 90% 개찰 회차만 그 회차 요약 build로 세고, 대역 아래는 드리지 않는 값, 명단 시각을 모르면 계산 전이다", async () => {
    const { calls, run } = harness();

    const result = await success(await run([3n], [1n, 3n, 4n, 6n, 7n, 8n], ["national"]));

    expect(calls.rules).toEqual([[1n, 6n, 7n, 8n]]);
    expect(result.businesses[0]?.rows.map((row) => row.models[0]?.value)).toEqual([
      { state: "value", rate: pct("90.3600"), inSample: false, won: null, belowFloor: null },
      { state: "none", reason: "not-offered" },
      { state: "none", reason: "not-computed" },
      // 2025-12 개찰은 규칙이 학습한 달이다.
      { state: "value", rate: pct("90.3600"), inSample: true, won: null, belowFloor: null },
      { state: "none", reason: "not-offered" },
      { state: "none", reason: "not-computed" },
    ]);
  });

  test("방식 id를 고르면 그 방식만 모델 목록 순서로 답하고 모르는 id는 빠지며, 전국 규칙을 묻지 않으면 명단을 세지 않는다", async () => {
    const { calls, run } = harness();

    const result = await success(await run([3n], [1n], ["b0", "x9", "k2"]));

    expect(result.modelIds).toEqual(["k2", "b0"]);
    expect(result.businesses[0]?.rows[0]?.models.map((model) => model.modelId)).toEqual(["k2", "b0"]);
    expect(calls.rules).toEqual([]);
  });

  test("고른 사업장 가운데 하나라도 계정의 등록 사업장이 아니면 회차·명단·재생 성적을 읽기 전에 거절한다", async () => {
    const { calls, run } = harness();

    const result = await run([3n, 77n], [1n]);

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(calls.facts).toEqual([]);
    expect(calls.rules).toEqual([]);
    expect(calls.replay).toEqual([]);
  });

  test("재생 성적에는 고른 사업장의 업체만 묻는다", async () => {
    const { calls, run } = harness({ businesses: [linked(3n, 7701n), linked(5n, 7702n), linked(9n, 7709n)] });

    await run([5n, 3n], [1n, 2n]);

    expect(calls.replay).toEqual([{ supplierPartyIds: [7702n, 7701n], auctionAttemptIds: [1n, 2n] }]);
  });

  test("원본 업체로 이어지지 않은 사업장은 재생 성적을 읽지 않고 선정이 없으며, 전국 규칙 값은 그래도 낸다", async () => {
    const unobserved: RegisteredBusinessRecord = { ...linked(3n, 7701n), supplier: { kind: "unobserved" } };
    const { calls, run } = harness({ businesses: [unobserved] });

    const result = await success(await run([3n], [1n, 3n]));

    const [business] = result.businesses;
    expect(business?.linked).toBe(false);
    expect(business?.selections).toEqual([]);
    expect(business?.replayedAuctions).toBe(0);
    expect(business?.rows.map((row) => row.replay)).toEqual([{ state: "none", reason: "not-computed" }, { state: "none", reason: "not-offered" }]);
    expect(business?.rows[0]?.models.map((model) => model.value.state)).toEqual(["none", "none", "none", "value"]);
    expect(result.replayBuild).toBeNull();
    expect(calls.replay).toEqual([]);
  });

  test("재생 성적 읽기가 실패하거나 reader가 배선되지 않았으면 계산 전으로 삼키지 않고 의존성 장애다", async () => {
    const failing = harness({ replay: { read: async () => { throw new Error("mart down"); } } });
    const unwired = harness({ replay: null });

    const results = [await failing.run([3n], [1n]), await unwired.run([3n], [1n])];

    for (const result of results) expect(result._tag === "Left" && result.left).toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});
