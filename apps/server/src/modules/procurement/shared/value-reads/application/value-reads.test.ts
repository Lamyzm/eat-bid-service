import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal, toMilliseconds, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

import { accountLearnedFirm } from "../../../../../../fixtures/learned-firm.fixture";
import { learnedReaderOf, marketRoundsOf } from "../../../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../../../fixtures/value-reads.fixture";
import { createUnitOfWork } from "../../../../../platform/database/unit-of-work";
import { kstMonth } from "../../../domain/kst-month";
import { DecideFirmValueModels } from "../../../application/decide-firm-value-models";
import { DecideLearnedPick } from "../../../application/decide-learned-pick";
import { DecideMarketPick } from "../../../application/decide-market-pick";
import type { DecideSegmentPick } from "../../../application/decide-segment-pick";
import { DecideValueModelSelection } from "../../../application/decide-value-model-selection";
import { ValueCheckScoreRowsInvalid, type ValueCheckScoreReader } from "../../../application/value-check-score-reader";
import { ValueReads, type ValueReadFailure } from "./value-reads";

const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");

/** `failures`번 실패한 뒤 성공하는 읽기다. 부른 횟수를 센다. */
function flaky(failures: number) {
  const calls = { count: 0 };
  return {
    calls,
    read: async () => {
      calls.count += 1;
      if (calls.count <= failures) throw new Error(`연결 끊김 ${calls.count}`);
      return "값";
    },
  };
}

describe("값 재료 읽기", () => {
  test("한 번에 읽히면 다시 읽지 않고 기록도 남기지 않는다", async () => {
    const failures: ValueReadFailure[] = [];
    const { read, calls } = flaky(0);
    expect(await valueReads({ failures }).read("selection", read)).toEqual({ ok: true, value: "값" });
    expect(calls.count).toBe(1);
    expect(failures).toEqual([]);
  });

  test("첫 읽기가 실패하면 짧게 기다려 한 번만 다시 읽고, 읽혔으면 회복으로 기록한다", async () => {
    const failures: ValueReadFailure[] = [];
    const waited: ElapsedMilliseconds[] = [];
    const { read, calls } = flaky(1);
    const reads = new ValueReads(fixedClock(NOW), (failure) => failures.push(failure), () => true, async (duration) => { waited.push(duration); });
    expect(await reads.read("learned", read)).toEqual({ ok: true, value: "값" });
    expect(calls.count).toBe(2);
    expect(waited.map(toMilliseconds)).toEqual([100]);
    expect(failures).toMatchObject([{ source: "learned", outcome: "recovered", error: { message: "연결 끊김 1" } }]);
  });

  test("다시 읽어도 실패하면 마지막 원인을 기록하고 읽지 못했다고 답한다", async () => {
    const failures: ValueReadFailure[] = [];
    const { read, calls } = flaky(9);
    expect(await valueReads({ failures }).read("market", read)).toEqual({ ok: false });
    expect(calls.count).toBe(2);
    expect(failures).toMatchObject([{ source: "market", outcome: "failed", error: { message: "연결 끊김 2" } }]);
  });

  test("일시 오류가 아니면 다시 읽지 않고 바로 실패로 기록한다", async () => {
    const failures: ValueReadFailure[] = [];
    const { read, calls } = flaky(1);
    expect(await valueReads({ failures, isTransient: () => false }).read("learned", read)).toEqual({ ok: false });
    expect(calls.count).toBe(1);
    expect(failures).toMatchObject([{ source: "learned", outcome: "failed", error: { message: "연결 끊김 1" } }]);
  });

  test("첫 읽기가 오래 걸려 실패했으면 다시 읽지 않는다 — 같은 시간을 한 번 더 쓰면 요청 시간을 넘긴다", async () => {
    const failures: ValueReadFailure[] = [];
    const { read, calls } = flaky(9);
    const instants = [NOW, NOW.add({ seconds: 16 })];
    const slow: Clock = { now: () => instants.shift() ?? NOW };
    expect(await valueReads({ failures, clock: slow }).read("segment", read)).toEqual({ ok: false });
    expect(calls.count).toBe(1);
    expect(failures).toMatchObject([{ source: "segment", outcome: "failed" }]);
  });
});

describe("값 결정이 재료마다 읽기 실패를 기록한다(#1308)", () => {
  const FIRM = BigInt(8004);
  const month = kstMonth("2026-12");
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const businesses = { find: async () => ({ kind: "not-found" as const }), list: async () => [] };
  const broken = async (): Promise<never> => { throw new Error("연결 끊김"); };

  function subject(failures: ValueReadFailure[], scores: Pick<ValueCheckScoreReader, "readActiveForFirm" | "readActiveForFirms">) {
    const clock = fixedClock(NOW);
    const reads = valueReads({ failures });
    const market = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: broken }), clock, reads);
    const models = new DecideFirmValueModels(
      new DecideValueModelSelection(scores as ValueCheckScoreReader, clock),
      { decide: broken, decideFromRounds: broken } as unknown as DecideSegmentPick,
      reads,
    );
    return new DecideLearnedPick(snapshot, accountLearnedFirm({ businesses: [{
      registeredBusinessId: BigInt(1), businessNumber: "1234567890", registeredAt: NOW,
      supplier: { kind: "linked", supplierPartyId: FIRM }, location: null,
    }] }), {
      ...learnedReaderOf({ read: broken }),
      readFirms: broken,
    }, market, reads, models);
  }

  test("업체 하나든 계정 전체든 선정·K2 값·업체 시장의 실패를 각각 한 번씩 남기고, 결정은 읽지 못함으로 닫힌다", async () => {
    const single: ValueReadFailure[] = [];
    const one = await subject(single, { readActiveForFirm: broken, readActiveForFirms: broken })
      .decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)] });
    expect(one).toMatchObject({ kind: "on", models: null, values: null });
    expect(single.map((failure) => `${failure.source}:${failure.outcome}`).sort()).toEqual(["learned:failed", "market:failed", "selection:failed"]);

    const batch: ValueReadFailure[] = [];
    const all = await subject(batch, { readActiveForFirm: broken, readActiveForFirms: broken })
      .decideForWorkspace({ workspaceId: BigInt(4), month, auctionAttemptIds: [BigInt(1)], withModels: true });
    expect(all.firms.get(FIRM)).toMatchObject({ kind: "on", models: null, values: null });
    expect(batch.map((failure) => `${failure.source}:${failure.outcome}`).sort()).toEqual(["learned:failed", "market:failed", "selection:failed"]);
  });

  test("성적이 없는 업체는 실패로 기록하지 않고, V6 재료 실패는 따로 기록한다", async () => {
    const failures: ValueReadFailure[] = [];
    const decision = await subject(failures, { readActiveForFirm: async () => null, readActiveForFirms: async () => new Map() })
      .decide({ scope: { kind: "firm", supplierPartyId: FIRM }, month, auctionAttemptIds: [BigInt(1)], withModels: true });
    expect(decision).toMatchObject({ kind: "on", models: { selection: { selection: { reason: "few-records" } }, segment: null } });
    expect(failures.map((failure) => failure.source).sort()).toEqual(["learned", "market", "segment"]);
  });

  test("업체 하나의 성적 줄만 계약을 어기면 그 업체의 선정만 읽지 못함으로 닫고 한 번 기록하며, 다른 업체의 선정은 그대로 낸다(#1323)", async () => {
    const OTHER = BigInt(8005);
    const failures: ValueReadFailure[] = [];
    const scores = {
      readActiveForFirms: async () => new Map([[FIRM, new ValueCheckScoreRowsInvalid(new RangeError("행 계약 위반"))], [OTHER, null]]),
    } as unknown as ValueCheckScoreReader;
    const models = new DecideFirmValueModels(
      new DecideValueModelSelection(scores, fixedClock(NOW)),
      { decide: broken, decideFromRounds: broken } as unknown as DecideSegmentPick,
      valueReads({ failures }),
    );
    const decided = await models.decideFirms({ supplierPartyIds: [FIRM, OTHER], auctionAttemptIds: [BigInt(1)], roundsByFirm: null });
    expect(decided.get(FIRM)).toBeNull();
    expect(decided.get(OTHER)).toMatchObject({ selection: { selection: { reason: "few-records" } } });
    expect(failures).toMatchObject([{ source: "selection", outcome: "failed", error: { name: "ValueCheckScoreRowsInvalid" } }]);
  });

  test("업체 하나의 K2 값 줄만 계약을 어겨도 그 업체의 실패를 기록한다", async () => {
    const failures: ValueReadFailure[] = [];
    const reads = valueReads({ failures });
    const market = new DecideMarketPick(snapshot, businesses, marketRoundsOf({ findRounds: async () => [] }), fixedClock(NOW), reads);
    const accounts = accountLearnedFirm({ businesses: [{
      registeredBusinessId: BigInt(1), businessNumber: "1234567890", registeredAt: NOW,
      supplier: { kind: "linked", supplierPartyId: FIRM }, location: null,
    }] });
    await new DecideLearnedPick(snapshot, accounts, { read: broken, readFirms: async () => new Map([[FIRM, null]]) }, market, reads)
      .decideForWorkspace({ workspaceId: BigInt(4), month, auctionAttemptIds: [BigInt(1)], withModels: true });
    expect(failures).toMatchObject([{ source: "learned", outcome: "failed", error: { name: "LearnedPickRowsInvalid" } }]);
  });
});
