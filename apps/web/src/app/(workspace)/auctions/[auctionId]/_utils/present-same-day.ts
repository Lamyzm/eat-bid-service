/**
 * @module 책임: 공고 상세 머리 옆 `같은 날 이 학교 공고` 줄과 지난 낙찰 그림이 점을 읽을 참가제한지역을, 이미 읽은 열린 공고 줄·기관 장부에서 고른다.
 */
import type { OpenAuction } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { buildAuctionRoute } from '@/routing/auction';

import type { PastAwardsView } from '../_past/utils/past-view';
import { moneyText } from './base-rate';
import type { SameDayLine } from './heading-view';
import { kstClock, kstDate } from './kst-time';

/**
 * 지역 점을 읽을 참가제한지역이다. 공고의 첫 참가제한지역을 쓴다 — 공고지역(시군구)과 참가제한지역은 다른 코드 체계라 이름으로 짝짓지
 * 않는다(AGENTS 6). 참가제한지역이 여럿인 공고는 eaT가 실은 첫 지역이 대표다.
 */
export function areaOf(row: OpenAuction | null): PastAwardsView['area'] {
  const area = row?.eligibilityAreas?.[0];
  return area === undefined ? null : { id: area.codeValueId, name: area.label ?? '이 지역' };
}

/** 개찰 전: 같은 날 마감하는 이 학교의 다른 열린 공고다. */
export function sameDayFromOpen(
  rows: readonly OpenAuction[],
  auctionId: string
): readonly SameDayLine[] {
  return rows
    .filter((row) => row.auctionAttemptId !== auctionId)
    .map((row) => ({
      auctionId: row.auctionAttemptId,
      href: buildAuctionRoute({ auctionId: row.auctionAttemptId }),
      title: row.itemLabel ?? row.title ?? '공고',
      amountText: row.baseAmount === null ? '–' : moneyText(row.baseAmount.amount),
      detail: row.closesAt === null ? null : `${kstClock(row.closesAt)} 마감`
    }));
}

/** 개찰 뒤: 같은 날 개찰한 이 학교의 다른 공고다(기관 장부에서). */
export function sameDayFromPast(
  past: PastAwardsView,
  rows: readonly AuctionLedgerRowWire[],
  openedAt: string | null
): readonly SameDayLine[] {
  if (openedAt === null) return [];
  const day = kstDate(openedAt);
  const titles = new Map(rows.map((row) => [row.auctionId, row.title]));
  return past.rows
    .filter(
      (row) =>
        !row.isThis &&
        rows.some(
          (ledger) => ledger.auctionId === row.auctionId && kstDate(ledger.openedAt) === day
        )
    )
    .map((row) => ({
      auctionId: row.auctionId,
      href: buildAuctionRoute({ auctionId: row.auctionId }),
      title: titles.get(row.auctionId) ?? '공고',
      amountText: row.baseText,
      detail: `참여 ${row.bidderText} · ${row.gapText}`
    }));
}
