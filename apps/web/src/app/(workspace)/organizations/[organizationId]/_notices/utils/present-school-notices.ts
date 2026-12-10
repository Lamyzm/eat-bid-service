/**
 * @module 책임: 학교의 지난 공고 표 한 줄(개찰일·공고명·기초금액·참여 수·낙찰 값과 낙찰 업체·하한선, 넣은 사업장마다 내 값·상태·
 * 낙찰과 차이)을 공고 묶음에서 만든다. 줄은 그 공고의 상세로 간다.
 */
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import {
  gapToWinning,
  ownStateOf,
  shownRate,
  type ResultState
} from '@/entities/auction-ledger/utils/ledger-result';

import type {
  SchoolAuction,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** 넣은 사업장 하나의 칸이다. 넣지 않은 사업장은 줄에 없다. */
export interface SchoolOwnLine {
  readonly name: string;
  /** 기초금액 대비 %(소수 셋째)다. 예정가격을 몰라 옮길 수 없으면 null이다. */
  readonly value: string | null;
  readonly state: ResultState;
  /** `0.122` 꼴이다. 하한 위였지만 지지 않은 줄에만 있다. */
  readonly gap: string | null;
}

/** 낙찰 칸이다. 낙찰이면 값과 업체, 아니면 결과 하나다. */
export type SchoolOutcome =
  | {
      readonly kind: 'awarded';
      readonly value: string | null;
      /** 업체 이름이다. 이름이 없으면 `name`이 null, 누가 땄는지 모르면 칸 자체가 `unknown`이다. */
      readonly winner:
        | { readonly kind: 'named'; readonly name: string | null }
        | { readonly kind: 'unknown' };
    }
  | { readonly kind: 'failed' }
  | { readonly kind: 'undetermined' };

export interface SchoolNoticeLine {
  readonly auctionId: string;
  readonly href: AuctionRoute;
  /** `12월 4일`, 창의 마지막 해가 아니면 `2025년 12월 4일`이다. */
  readonly dateText: string;
  readonly weekday: string;
  readonly title: string | null;
  readonly baseAmount: string;
  readonly bidderCount: number;
  readonly outcome: SchoolOutcome;
  /** 이 공고 하한선(기초금액 대비 %)이다. 모르면 null이다. */
  readonly floor: string | null;
  readonly own: readonly SchoolOwnLine[];
}

/** `30402634.00` → `30402634`. 장부 금액은 원 단위 올림이라 소수부가 늘 0이다. */
function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
}

function outcomeOf(row: AuctionLedgerRowWire): SchoolOutcome {
  const { outcome } = row;
  if (outcome.state !== 'awarded') return { kind: outcome.state };
  return {
    kind: 'awarded',
    value: outcome.winning === null ? null : shownRate(outcome.winning.rate.value),
    winner:
      row.winner === undefined || row.winner === null
        ? { kind: 'unknown' }
        : { kind: 'named', name: row.winner.name }
  };
}

function ownLines(
  auction: SchoolAuction,
  businesses: readonly SchoolBusiness[]
): readonly SchoolOwnLine[] {
  return businesses.flatMap((business) => {
    const row = auction.byBusiness.get(business.businessId);
    const state = row === undefined ? null : ownStateOf(row);
    if (row === undefined || state === null) return [];
    const value = row.own?.value ?? null;
    return [
      {
        name: business.name,
        value: value === null ? null : shownRate(value.rate.value),
        state,
        gap: gapToWinning(row)
      }
    ];
  });
}

export function presentSchoolNotices(
  auctions: readonly SchoolAuction[],
  businesses: readonly SchoolBusiness[],
  lastYear: number
): readonly SchoolNoticeLine[] {
  return auctions.map((auction) => {
    const { row, openedOn } = auction;
    const day = `${openedOn.month}월 ${openedOn.day}일`;
    return {
      auctionId: auction.auctionId,
      href: buildAuctionRoute({ auctionId: auction.auctionId }),
      dateText: openedOn.year === lastYear ? day : `${openedOn.year}년 ${day}`,
      weekday: WEEKDAYS[openedOn.dayOfWeek - 1] ?? '',
      title: row.title,
      baseAmount: wholeWon(row.baseAmount.amount),
      bidderCount: row.bidderCount,
      outcome: outcomeOf(row),
      floor: row.floor === null ? null : shownRate(row.floor.rate.value),
      own: ownLines(auction, businesses)
    };
  });
}
