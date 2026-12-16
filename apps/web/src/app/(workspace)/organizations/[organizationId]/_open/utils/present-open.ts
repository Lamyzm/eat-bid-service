/**
 * @module 책임: 이 학교의 지금 열린 공고(열린 공고 목록을 기관으로 거른 것)와 공고마다 사업장 값 칸을 열린 공고 줄 표시 모델로 옮긴다.
 * 남은 시간은 요청 시각 하나로 센다.
 */
import type { OpenAuction } from '@eatbid/contracts/api/v1/auctions';
import type { MyAuctionBidValuesV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import { buildAuctionRoute } from '@/routing/auction';
import { formatTimeLeft, formatWon, isTimeLeftSoon } from '@/shared/lib/number-format';

import {
  kstClock,
  kstMonthDayShort
} from '@/app/(workspace)/organizations/[organizationId]/_utils/kst-time';
import type { OpenNoticeRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { floorRateText } from '@/app/(workspace)/organizations/[organizationId]/_past/utils/present-past';

/** 품목 글 `가공식품 외 6`이다. 원천 라벨은 쉼표로 이은 원자들이다. */
function itemsText(label: string | null): string {
  if (label === null) return '품목 모름';
  const atoms = label
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const [first] = atoms;
  if (first === undefined) return '품목 모름';
  return atoms.length > 1 ? `${first} 외 ${atoms.length - 1}` : first;
}

function valuesOf(
  read: MyAuctionBidValuesV1Response | null
): Readonly<Record<string, BidValueCellView>> | null {
  if (read === null || read.state !== 'open') return null;
  return Object.fromEntries(
    read.cells.map((entry) => [entry.registeredBusinessId, presentBidValue(entry.cell)])
  );
}

export function presentOpenRow(
  row: OpenAuction,
  values: MyAuctionBidValuesV1Response | null,
  now: string
): OpenNoticeRow {
  const base = row.baseAmount?.amount.split('.')[0] ?? null;
  const left =
    row.closesAt === null
      ? null
      : Temporal.Instant.from(now).until(Temporal.Instant.from(row.closesAt));
  const detail = [
    row.displayBidNo,
    base === null ? null : `기초금액 ${formatWon(base)}`,
    row.floorRate === null ? null : `하한율 ${floorRateText(row.floorRate.value)}`,
    itemsText(row.itemLabel)
  ].filter((part) => part !== null);
  return {
    auctionId: row.auctionAttemptId,
    href: buildAuctionRoute({ auctionId: row.auctionAttemptId }),
    closeText:
      row.closesAt === null
        ? '마감 모름'
        : `${kstMonthDayShort(row.closesAt)} ${kstClock(row.closesAt)} 마감`,
    leftText: left === null ? null : formatTimeLeft(left),
    soon: left !== null && isTimeLeftSoon(left),
    title: row.title ?? '공고 이름 모름',
    detailText: detail.join(' · '),
    base: base === null ? null : Number(base),
    baseText: base === null ? null : formatWon(base),
    values: valuesOf(values)
  };
}
