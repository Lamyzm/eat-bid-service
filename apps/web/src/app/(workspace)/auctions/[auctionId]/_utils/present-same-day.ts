/**
 * @module 책임: 공고 상세 오른쪽 `같은 날 이 학교 공고` 줄(품목·금액 한 줄)과 지난 낙찰 그림이 점을 읽을 참가제한지역을, 이미 읽은 열린 공고 줄·
 * 기관 장부·같은 날 공고의 품목에서 고른다.
 */
import type { OpenAuction } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { buildAuctionRoute } from '@/routing/auction';

import type { PastAwardsView } from '../_past/utils/past-view';
import { moneyText } from './base-rate';
import type { SameDayLine } from './heading-view';
import { kstClock, kstDate } from './kst-time';

/** 품목도 공고명도 모르는 공고다. 공고명은 품목이 없을 때 그 자리를 대신하고, 판 폭보다 길면 말줄임으로 끝난다(#1136). */
const UNKNOWN_ITEM = '품목 모름';

/** 품목 줄 글이다. eaT 품목 라벨은 쉼표 앞뒤에 빈칸이 들쭉날쭉해(`육류 , 가금류`) 읽을 때 끊기므로 쉼표 둘레 빈칸만 고른다. 낱말은 바꾸지 않는다. */
function itemText(label: string | null | undefined): string {
  return label === null || label === undefined ? UNKNOWN_ITEM : label.replace(/\s*,\s*/gu, ', ');
}

/**
 * 지역 점을 읽을 참가제한지역이다. 공고의 첫 참가제한지역을 쓴다 — 공고지역(시군구)과 참가제한지역은 다른 코드 체계라 이름으로 짝짓지
 * 않는다(AGENTS 6). 참가제한지역이 여럿인 공고는 eaT가 실은 첫 지역이 대표다.
 */
export function areaOf(row: OpenAuction | null): PastAwardsView['area'] {
  const area = row?.eligibilityAreas?.[0];
  return area === undefined ? null : { id: area.codeValueId, name: area.label ?? '이 지역' };
}

/** 개찰 전: 같은 날 마감하는 이 학교의 다른 열린 공고다. */
export function sameDayOpenRows(
  rows: readonly OpenAuction[],
  auctionId: string
): readonly OpenAuction[] {
  return rows.filter((row) => row.auctionAttemptId !== auctionId);
}

/** 개찰 전 줄이다. 목록 줄에 품목이 없으면 공고 상세에서 읽은 품목(`items`)을, 그것도 없으면 목록 줄의 공고명을 쓴다. */
export function sameDayFromOpen(
  rows: readonly OpenAuction[],
  items: ReadonlyMap<string, string | null>
): readonly SameDayLine[] {
  return rows.map((row) => ({
    auctionId: row.auctionAttemptId,
    href: buildAuctionRoute({ auctionId: row.auctionAttemptId }),
    itemText: itemText(row.itemLabel ?? items.get(row.auctionAttemptId) ?? row.title),
    amountText: row.baseAmount === null ? '–' : moneyText(row.baseAmount.amount),
    detail: []
  }));
}

/** 개찰 뒤: 같은 날 개찰한 이 학교의 다른 공고 id다(기관 장부에서). 품목은 장부에 없어 공고마다 따로 읽는다. */
export function sameDayIdsFromPast(
  past: PastAwardsView,
  rows: readonly AuctionLedgerRowWire[],
  openedAt: string | null
): readonly string[] {
  if (openedAt === null) return [];
  const day = kstDate(openedAt);
  return past.rows
    .filter(
      (row) =>
        !row.isThis &&
        rows.some(
          (ledger) => ledger.auctionId === row.auctionId && kstDate(ledger.openedAt) === day
        )
    )
    .map((row) => row.auctionId);
}

/**
 * 개찰 뒤 줄이다. 사실은 두 줄 — 개찰 시각·참여, 그리고 하한선과 차이 — 이다. 차이 숫자를 `·` 띠 끝에 붙이면 무엇과의 차이인지 말이 없어
 * 소리 내 읽기에서 막혔다(#1136). 이름은 같은 화면 점그림 팁과 같다.
 */
export function sameDayFromPast(
  past: PastAwardsView,
  rows: readonly AuctionLedgerRowWire[],
  ids: readonly string[],
  items: ReadonlyMap<string, string | null>
): readonly SameDayLine[] {
  const opened = new Map(rows.map((row) => [row.auctionId, row.openedAt]));
  return past.rows
    .filter((row) => ids.includes(row.auctionId))
    .map((row) => {
      const openedAt = opened.get(row.auctionId);
      return {
        auctionId: row.auctionId,
        href: buildAuctionRoute({ auctionId: row.auctionId }),
        itemText: itemText(items.get(row.auctionId)),
        amountText: row.baseText,
        detail: [
          `${openedAt === undefined ? '' : `${kstClock(openedAt)} 개찰 · `}참여 ${row.bidderText}`,
          `하한선과 차이 ${row.gapText}`
        ]
      };
    });
}
