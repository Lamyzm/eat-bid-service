import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import {
  eatbidStateOf,
  gapToWinning,
  ownStateOf,
  shownRate
} from '@/entities/auction-ledger/utils/ledger-result';

import { learnedValue } from '@/app/(workspace)/auctions/[auctionId]/__fixtures__/detail';
import { presentValues } from './present-values';

const business = { businessId: '3', name: '오뚜기축산', supplierPartyId: '4200' };

function one(input: Parameters<typeof presentValues>[0]) {
  const row = presentValues(input)[0];
  if (row === undefined) throw new Error('사업장 줄이 있어야 한다.');
  return row;
}

describe('사업장 값 칸', () => {
  test('개찰 뒤 값·상태·낙찰과 차이는 결과 화면과 같은 장부 규칙으로 낸다', () => {
    const ledger = ledgerRow({
      own: { value: ledgerValue('89.6045'), belowFloor: false, won: false }
    });
    const row = one({
      phase: 'awarded',
      businesses: [business],
      ledgerRows: [ledger],
      bidValues: new Map()
    });
    expect(row.own).toEqual({
      kind: 'value',
      rate: shownRate('89.6045'),
      won: null,
      state: ownStateOf(ledger),
      note: `낙찰과 차이 ${gapToWinning(ledger)}%p`
    });
    expect(row.eatbid).toEqual({
      kind: 'value',
      rate: shownRate(ledger.eatbid.state === 'value' ? ledger.eatbid.value.rate.value : ''),
      won: null,
      state: eatbidStateOf(ledger),
      note: null
    });
    expect(row.own).toMatchObject({ rate: '89.605', note: '낙찰과 차이 0.205%p' });
  });

  test('하한미달 값은 낙찰과 차이 대신 하한과의 거리를 쓴다', () => {
    const row = one({
      phase: 'awarded',
      businesses: [business],
      ledgerRows: [
        ledgerRow({
          own: { value: ledgerValue('89.0495'), belowFloor: true, won: false },
          eatbid: { state: 'value', value: ledgerValue('89.0000'), modelVersion: 'x' }
        })
      ],
      bidValues: new Map()
    });
    expect(row.own).toMatchObject({ state: 'below', note: '하한보다 0.051%p 아래' });
    expect(row.eatbid).toMatchObject({ state: 'below', note: '하한보다 0.100%p 아래' });
  });

  test('넣지 않은 공고는 안 넣음, eatbid 값이 없으면 그 까닭, 장부 줄이 없으면 모름이다', () => {
    const notBid = one({
      phase: 'awarded',
      businesses: [business],
      ledgerRows: [ledgerRow({ own: null, eatbid: { state: 'none', reason: 'outside-pass' } })],
      bidValues: new Map()
    });
    expect(notBid.own).toEqual({ kind: 'not-bid' });
    expect(notBid.eatbid).toEqual({ kind: 'none', reason: 'outside-pass' });
    const missing = one({
      phase: 'awarded',
      businesses: [business],
      ledgerRows: [],
      bidValues: new Map()
    });
    expect(missing).toMatchObject({ own: { kind: 'unknown' }, eatbid: { kind: 'unknown' } });
  });

  test('유찰·명단 대기처럼 명단 금액 열이 없으면 칸에 장부 원 금액을 둔다', () => {
    const row = one({
      phase: 'failed',
      businesses: [business],
      ledgerRows: [ledgerRow({ outcome: { state: 'failed' } })],
      bidValues: new Map()
    });
    expect(row.own).toMatchObject({ state: 'failed', won: '1,000,000원' });
  });

  test('개찰 전에는 확장과 같은 값 응답을 쓰고 내 값 칸을 두지 않는다', () => {
    const businesses = [
      business,
      { businessId: '4', name: '신성유통', supplierPartyId: '4201' },
      { businessId: '5', name: '청솔푸드', supplierPartyId: '4202' }
    ];
    const rows = presentValues({
      phase: 'before-open',
      businesses,
      ledgerRows: [],
      bidValues: new Map([
        ['3', learnedValue('89.2170', '3532994.00')],
        ['4', { kind: 'forbidden' }]
      ])
    });
    expect(rows.map((row) => [row.eatbid, row.own])).toEqual([
      [{ kind: 'value', rate: '89.217', won: '3,532,994원', state: null, note: null }, null],
      [{ kind: 'none', reason: 'outside-pass' }, null],
      [{ kind: 'unknown' }, null]
    ]);
  });
});
