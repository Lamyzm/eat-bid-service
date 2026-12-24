import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, observedBidRate, Temporal } from "@eatbid/domain";

import { panelRound } from "../testing/panel-round.fixture";
import { pastAwardsOf } from "./past-awards";

const at = (day: string) => Temporal.Instant.from(`${day}T05:00:00Z`);
const floor90 = bidRate(canonicalDecimal("90.000", 3));
const winner = (label: string | null) => ({ winnerParty: { supplierPartyId: 7701n, label } });

describe("이 학교 지난 낙찰 고르기", () => {
  test("하한율이 같은 낙찰만 최근 것부터 다섯 건을 내고 이 공고와 유찰은 뺀다", () => {
    const rounds = [
      panelRound({ auctionAttemptId: 1n, openedAt: at("2026-06-01"), ...winner("가 업체") }),
      panelRound({ auctionAttemptId: 2n, openedAt: at("2026-11-20"), ...winner("나 업체") }),
      // 하한율이 다르면 낙찰값의 자리가 다르다.
      panelRound({ auctionAttemptId: 3n, openedAt: at("2026-11-25"), floorRate: bidRate(canonicalDecimal("88.000", 3)), ...winner("다 업체") }),
      // 하한 이상이 없어 유찰이다.
      panelRound({ auctionAttemptId: 4n, openedAt: at("2026-11-24"), lowestValidRate: null, validSupplierCount: 0 }),
      // 지금 보는 공고다.
      panelRound({ auctionAttemptId: 9n, openedAt: at("2026-12-01"), ...winner("라 업체") }),
      ...[5n, 6n, 7n, 8n].map((id) => panelRound({ auctionAttemptId: id, openedAt: at(`2026-0${id}-15`), ...winner(null) })),
    ];
    const rows = pastAwardsOf(rounds, { auctionAttemptId: 9n, floorRate: floor90 });
    expect(rows.map((row) => row.auctionAttemptId)).toEqual([2n, 8n, 7n, 6n, 1n]);
    expect(rows[0]).toMatchObject({ winnerName: "나 업체", value: { rate: "90.0020", amount: { amount: "900020.00" } } });
    expect(rows[1]!.winnerName).toBeNull();
  });

  test("낙찰값을 기초금액 대비로 옮길 수 없는 회차는 견줄 수 없어 뺀다", () => {
    const rounds = [panelRound({ auctionAttemptId: 1n, plannedAmount: null, lowestValidRate: observedBidRate("90.002") })];
    expect(pastAwardsOf(rounds, { auctionAttemptId: 9n, floorRate: floor90 })).toEqual([]);
  });
});
