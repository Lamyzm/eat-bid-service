import { describe, expect, test } from "bun:test";

import { ValueCheckScoreRowsInvalid } from "../../application/value-check-score-reader";
import { DrizzleReplayValueReader } from "./drizzle-replay-value-reader";
import { DrizzleValueCheckScoreReader } from "./drizzle-value-check-score-reader";

const BROKEN = 8001n;
const SOUND = 8002n;
const UNSCORED = 8003n;

function row(supplierPartyId: bigint, expectedWins: string) {
  return {
    build_id: "7", supplier_party_id: String(supplierPartyId), month: "2026-11", model_id: "k2", model_version: null,
    outcome: "no-model", auction_count: 30, expected_wins: null, replay_wins: null, expected_amount: null, replay_amount: null,
    actual_expected_wins: expectedWins, actual_replay_wins: 2, actual_expected_amount: "20000000.00", actual_replay_amount: "19000000.00",
    wins_difference_low: null, wins_difference_high: null, amount_difference_low: null, amount_difference_high: null,
    calc_version: "vcr3-a", computed_at: "2026-12-10T00:55:00.000000Z",
  };
}

/** 첫 업체의 줄만 소수 자릿수 계약을 어긴다. */
const scores = new DrizzleValueCheckScoreReader({ execute: async () => [row(BROKEN, "2.0"), row(SOUND, "2.000000")] });

describe("업체 묶음의 성적 읽기(#1323)", () => {
  test("한 업체의 줄이 계약을 어겨도 다른 업체의 성적과 성적 없음은 그대로 답한다", async () => {
    const firms = await scores.readActiveForFirms([BROKEN, SOUND, UNSCORED]);
    expect(firms.get(BROKEN)).toBeInstanceOf(ValueCheckScoreRowsInvalid);
    expect(firms.get(SOUND)).toMatchObject({ buildId: 7n, rows: [{ month: "2026-11" }] });
    expect(firms.get(UNSCORED)).toBeNull();
  });

  test("업체 하나만 읽을 때 그 줄이 계약을 어기면 성적 없음이라 답하지 않고 던진다", async () => {
    const one = new DrizzleValueCheckScoreReader({ execute: async () => [row(BROKEN, "2.0")] });
    await expect(one.readActiveForFirm(BROKEN)).rejects.toBeInstanceOf(ValueCheckScoreRowsInvalid);
  });

  test("다시 계산한 값 읽기는 계약을 어긴 업체를 계산 전으로 삼키지 않고 던진다", async () => {
    const replays = new DrizzleReplayValueReader({ execute: async () => [] }, scores);
    await expect(replays.read({ supplierPartyIds: [BROKEN, SOUND], auctionAttemptIds: [1n] })).rejects.toBeInstanceOf(ValueCheckScoreRowsInvalid);
  });
});
