import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { noticeSeatReaderFor } from "../../../../fixtures/amount-access.fixture";
import type { NoticeSeatReader } from "../shared/notice-seats/application/notice-seat-reader";
import type { AccountPassReader } from "./account-pass-store";
import { CheckAuctionAmountAccess } from "./auction-amount-access";

const clock = fixedClock(Temporal.Instant.from("2026-12-06T05:00:00Z"));

function passes(holds: boolean | "broken", asked: unknown[] = []): AccountPassReader {
  return {
    holdsActivePass: async (input) => {
      asked.push(input);
      if (holds === "broken") throw new Error("이용권 표를 읽지 못했다");
      return holds;
    },
  };
}

/** 이 계정의 자리는 경남 김해시(15653)다. */
const SEATS = ["15653"];
const accessOf = (pass: boolean | "broken", seats: NoticeSeatReader, ids: readonly bigint[], asked: unknown[] = []) =>
  new CheckAuctionAmountAccess(passes(pass, asked), seats, clock).forWorkspace({ workspaceId: 4n, auctionAttemptIds: ids });
const OUT_OF_SEAT = { kind: "withheld", reason: "out-of-seat" } as const;

describe("계정 이용권과 자리로 금액 판정", () => {
  test("이용권이 있는 계정은 자리에 열린 공고를 모두 받고, 조회 시각으로 한 번만 묻는다", async () => {
    const asked: unknown[] = [];
    const access = await accessOf(true, noticeSeatReaderFor(SEATS), [1n, 2n, 1n], asked);
    expect([...access.entries()]).toEqual([[1n, { kind: "granted" }], [2n, { kind: "granted" }]]);
    expect(asked).toEqual([{ workspaceId: 4n, at: clock.now() }]);
  });

  test("시도 전체 공고와 여러 지역 공고도 자리 지역이 들면 받고, 다른 지역이나 지역을 모르는 공고는 받지 않는다", async () => {
    const access = await accessOf(true, noticeSeatReaderFor(SEATS, new Map([
      [1n, ["15000"]], [2n, ["15660", "15653"]], [3n, ["15660"]], [4n, []],
    ])), [1n, 2n, 3n, 4n]);
    expect([...access.values()]).toEqual([{ kind: "granted" }, { kind: "granted" }, OUT_OF_SEAT, OUT_OF_SEAT]);
  });

  test("자리가 없는 계정은 이용권이 있어도 어느 공고의 값도 받지 않는다", async () => {
    const access = await accessOf(true, noticeSeatReaderFor([], new Map([[1n, ["15653"]]])), [1n]);
    expect(access.get(1n)).toEqual(OUT_OF_SEAT);
  });

  test("이용권이 없는 계정은 자리를 묻지 않고 모든 공고가 옛 응답 낱말 no-seat로 막힌다", async () => {
    const access = await accessOf(false, { ...noticeSeatReaderFor(SEATS), readNotices: () => Promise.reject(new Error("묻지 않아야 한다")) }, [1n, 2n]);
    expect([...access.values()]).toEqual([{ kind: "withheld", reason: "no-seat" }, { kind: "withheld", reason: "no-seat" }]);
  });

  test("이용권이나 자리를 읽지 못하면 받을 수 있다고 추측하지 않고 모두 판정 실패로 막는다", async () => {
    const broken: NoticeSeatReader = { ...noticeSeatReaderFor(SEATS), readNotices: () => Promise.reject(new Error("자리 표를 읽지 못했다")) };
    for (const access of [await accessOf("broken", noticeSeatReaderFor(SEATS), [1n]), await accessOf(true, broken, [1n])]) {
      expect(access.get(1n)).toEqual({ kind: "withheld", reason: "unavailable" });
    }
  });

  test("빈 공고 목록은 이용권 표를 읽지 않는다", async () => {
    const asked: unknown[] = [];
    const access = await accessOf(true, noticeSeatReaderFor(SEATS), [], asked);
    expect(access.size).toBe(0);
    expect(asked).toEqual([]);
  });
});
