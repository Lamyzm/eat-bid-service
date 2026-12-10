/**
 * @module 책임: 사업장마다 이 공고의 eatbid 값과 내 값 칸(값·원 금액·상태·낙찰과 차이 또는 하한과의 거리, 값이 없으면 그 까닭)을 정한다.
 *
 * 개찰 뒤 값은 결과 화면과 같은 장부 줄(#307)에서, 같은 상태 규칙(`ownStateOf`·`eatbidStateOf`·`gapToWinning`)으로 읽는다 — 결과 표 줄과
 * 이 칸이 같은 공고에서 다른 숫자를 내지 않게 한다. 개찰 전 값은 확장과 같은 조회(사업장 하나 × 공고번호)에서 읽어 확장 패널과 같은
 * 숫자를 낸다. 같은 집 사업장을 합치지 않고 사업장마다 한 줄이다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import type { BusinessBidValueRead } from '@/api/account/server';
import {
  eatbidStateOf,
  gapToWinning,
  ownStateOf,
  shownRate,
  type ResultState
} from '@/entities/auction-ledger/utils/ledger-result';

import {
  gapText,
  moneyText,
  scaled
} from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import type { Phase } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';

export type ValueCell =
  | {
      readonly kind: 'value';
      /** 기초금액 대비 %(소수 셋째)다. */
      readonly rate: string;
      /** 원 금액이다. 개찰 전·명단 대기·유찰처럼 명단 금액 열이 없을 때만 칸에 둔다. */
      readonly won: string | null;
      /** 개찰 전에는 상태가 없다. */
      readonly state: ResultState | null;
      /** `낙찰과 차이 0.122%p` 또는 `하한보다 0.051%p 아래`다. */
      readonly note: string | null;
    }
  | { readonly kind: 'none'; readonly reason: 'outside-pass' | 'not-computed' }
  | { readonly kind: 'not-bid' }
  /** 값을 읽지 못했거나 장부에 이 공고 줄이 없다. */
  | { readonly kind: 'unknown' };

export interface BusinessValueRow {
  readonly businessId: string;
  readonly name: string;
  readonly eatbid: ValueCell;
  /** 개찰 전에는 내 값 칸이 없다. */
  readonly own: ValueCell | null;
}

export interface LinkedBusiness {
  readonly businessId: string;
  readonly name: string;
  readonly supplierPartyId: string;
}

function belowNote(rate: string, floor: string | null): string | null {
  if (floor === null || scaled(rate, 4) >= scaled(floor, 4)) return null;
  return `하한보다 ${gapText(floor, rate)}%p 아래`;
}

function showsWon(phase: Phase): boolean {
  return phase === 'waiting' || phase === 'failed' || phase === 'unknown';
}

function ownCell(row: AuctionLedgerRowWire, phase: Phase): ValueCell {
  const state = ownStateOf(row);
  const value = row.own?.value ?? null;
  if (state === null) return { kind: 'not-bid' };
  if (value === null) return { kind: 'unknown' };
  const gap = gapToWinning(row);
  return {
    kind: 'value',
    rate: shownRate(value.rate.value),
    won: showsWon(phase) ? moneyText(value.amount.amount) : null,
    state,
    note:
      gap !== null
        ? `낙찰과 차이 ${gap}%p`
        : state === 'below'
          ? belowNote(value.rate.value, row.floor?.rate.value ?? null)
          : null
  };
}

function eatbidCell(row: AuctionLedgerRowWire, phase: Phase): ValueCell {
  if (row.eatbid.state === 'none') return { kind: 'none', reason: row.eatbid.reason };
  const state = eatbidStateOf(row);
  const value = row.eatbid.value;
  return {
    kind: 'value',
    rate: shownRate(value.rate.value),
    won: showsWon(phase) ? moneyText(value.amount.amount) : null,
    state,
    note: state === 'below' ? belowNote(value.rate.value, row.floor?.rate.value ?? null) : null
  };
}

/**
 * 개찰 전 값은 확장 패널과 같은 규칙으로 읽는다(apps/extension `answeredBody`): 서버가 고른 값은 값, 그 공고가 값을 만들지 않거나
 * 열린 공고에서 못 찾으면 `계산 전`, 값을 받지 않는 사업장이면 `입금 확인 전`이다. 권한이 없는 계정도 값을 받지 않는 사업장이다.
 */
function bidValueCell(read: BusinessBidValueRead | undefined): ValueCell {
  if (read === undefined || read.kind === 'not-found') return { kind: 'unknown' };
  if (read.kind === 'forbidden') return { kind: 'none', reason: 'outside-pass' };
  const response = read.response;
  if (response.state === 'auction-not-found') return { kind: 'none', reason: 'not-computed' };
  if (response.state === 'business-not-enabled') return { kind: 'none', reason: 'outside-pass' };
  const cell = response.value;
  // 넣을 공고와 같은 값 칸(#533)이다. 이용권이 없으면 이용권 밖, 그 밖의 값 없음은 계산 전이다.
  if (response.state === 'valued' && cell?.state === 'no-pass')
    return { kind: 'none', reason: 'outside-pass' };
  if (cell === null || !('position' in cell)) return { kind: 'none', reason: 'not-computed' };
  return {
    kind: 'value',
    rate: shownRate(cell.position.baseRelativeRate.value),
    won: moneyText(cell.position.amount.amount),
    state: null,
    note: null
  };
}

export function presentValues(input: {
  readonly phase: Phase;
  readonly businesses: readonly LinkedBusiness[];
  /** 이 공고의 장부 줄이다. 사업장 id로 찾는다. */
  readonly ledgerRows: readonly AuctionLedgerRowWire[];
  readonly bidValues: ReadonlyMap<string, BusinessBidValueRead>;
}): readonly BusinessValueRow[] {
  return input.businesses.map((business) => {
    if (input.phase === 'before-open')
      return {
        businessId: business.businessId,
        name: business.name,
        eatbid: bidValueCell(input.bidValues.get(business.businessId)),
        own: null
      };
    const row = input.ledgerRows.find((candidate) => candidate.businessId === business.businessId);
    return {
      businessId: business.businessId,
      name: business.name,
      eatbid: row === undefined ? { kind: 'unknown' } : eatbidCell(row, input.phase),
      own: row === undefined ? { kind: 'unknown' } : ownCell(row, input.phase)
    };
  });
}
