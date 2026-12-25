/** 다시 보기 시험이 함께 쓰는 지어낸 명단이다. 기초금액 1,000만 원, 예정가격 1,005만 원, 하한율 90%라 하한은 9,045,000원(90.450%)이다. */
import type { AuctionRosterV1Response } from '@/api/auctions';

import { businessNotice, type BusinessValue } from './replay-notice';

const PLANNED = 10_050_000;
export const FLOOR_WON = 9_045_000;
export const OPENED = '2026-11-23T01:00:00Z';

const points = (value: string) => ({ value, unit: 'percentage-points' as const });
const money = (won: number) => ({ amount: `${won}.00`, currency: 'KRW' as const });
const status = { codeValueId: '3', code: '005', scheme: 'eat:bid-status', label: null };

export interface FixtureBid {
  readonly name: string | null;
  /** null이면 금액을 관측하지 못한 줄이다. */
  readonly won: number | null;
  readonly rate?: number;
  readonly rank?: number | null;
  readonly awarded?: boolean;
  readonly withdrawn?: boolean;
  readonly numbers?: readonly string[];
  readonly submittedAt?: string | null;
}

/** 후보 열다섯이다. 뽑힌 넷의 평균이 예정가격이다. */
const AMOUNTS = [
  9_800_000, 10_000_000, 9_850_000, 9_900_000, 10_020_000, 9_950_000, 10_250_000, 10_300_000,
  10_080_000, 9_700_000, 10_150_000, 10_200_000, 9_750_000, 10_100_000, 10_350_000
];
const DRAWN = new Set([2, 5, 9, 14]);

export function rosterOf(
  bids: readonly FixtureBid[],
  over: Partial<AuctionRosterV1Response> = {}
): AuctionRosterV1Response {
  const rows = bids.map((bid, index): AuctionRosterV1Response['rows'][number] => ({
    submissionId: String(index + 1),
    rosterOrdinal: index,
    supplier: {
      supplierPartyId: String(100 + index),
      sourceSupplierAccountId: String(200 + index),
      name: bid.name
    },
    sourceCalculatedAmount: money(bid.won ?? 1),
    submittedAmount: bid.won === null ? null : money(bid.won),
    bidRate: points((bid.rate ?? ((bid.won ?? 0) / PLANNED) * 100).toFixed(3)),
    rank: bid.rank ?? null,
    submittedAt:
      bid.submittedAt === undefined
        ? `2026-11-20T0${Math.floor(index / 60)}:${String(index % 60).padStart(2, '0')}:00Z`
        : bid.submittedAt,
    sourceStatus: status,
    withdrawal: bid.withdrawn === true ? { ...status, code: '1' } : null,
    drawNumbers: [...(bid.numbers ?? [])],
    belowFloor: bid.won === null ? null : bid.won < FLOOR_WON
  }));
  const awarded = rows[bids.findIndex((bid) => bid.awarded === true)];
  return {
    auctionId: '10',
    revisionId: '1',
    state: 'observed',
    rows,
    award:
      awarded === undefined
        ? null
        : {
            rosterOrdinal: awarded.rosterOrdinal,
            sourceCalculatedAmount: awarded.sourceCalculatedAmount,
            bidRate: awarded.bidRate,
            secondRate: null
          },
    draw: {
      state: 'observed',
      plannedAmount: money(PLANNED),
      floor: { rate: points('90.4500'), amount: money(FLOOR_WON) },
      candidates: AMOUNTS.map((won, index) => ({
        sequence: String(index + 1),
        ratio: { value: (won / 10_000_000).toFixed(6), unit: 'ratio' },
        amount: money(won),
        selected: DRAWN.has(index + 1)
      }))
    },
    meta: {
      rowCount: rows.length,
      sourceRosterSize: rows.length,
      observedAt: OPENED,
      provenance: {
        sourceSystem: 'eat',
        observationId: '1',
        normalizedRecordId: '1',
        contentSha256: 'a'.repeat(64)
      }
    },
    ...over
  };
}

export { businessNotice, type BusinessValue };
