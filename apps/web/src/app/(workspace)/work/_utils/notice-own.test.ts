import { describe, expect, test } from 'bun:test';
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import { canEnter, enteredCount, ownLines, standingLine, unknownOwner } from './notice-own';

const value = (rate: string, amount: string) => ({
  state: 'value',
  method: 'market-pick',
  position: {
    baseRelativeRate: { value: rate },
    amount: { amount, currency: 'KRW' }
  }
});
const row = (national: object, cells: Readonly<Record<string, object>> = {}) =>
  ({
    auctionId: '1',
    national,
    businesses: Object.entries(cells).map(([businessId, cell]) => ({ businessId, cell }))
  }) as unknown as NoticeValueRowWire;

const FIRMS = [
  { businessId: '1', shortName: '예시푸드' },
  { businessId: '2', shortName: '예시축산' },
  { businessId: '3', shortName: '예시유통' }
];
const NONE_ENTERED = new Map();

describe('공고 하나의 사업장 줄(notice-own)', () => {
  test('응답의 차례와 상관없이 등록 차례로 세우고 값과 금액을 화면의 글로 옮긴다', () => {
    const lines = ownLines(
      row(
        { state: 'not-offered' },
        { '2': value('89.8049', '5100868.0000'), '1': value('90.1', '5117680') }
      ),
      NONE_ENTERED,
      FIRMS.slice(0, 2)
    );
    expect(lines.map(({ name, own }) => [name, own.offer])).toEqual([
      ['예시푸드', { kind: 'value', value: { percent: '90.100%', won: '5117680' } }],
      ['예시축산', { kind: 'value', value: { percent: '89.804%', won: '5100868' } }]
    ]);
  });

  test('응답에 없는 사업장도 값 없는 줄로 남는다', () => {
    const lines = ownLines(
      row({ state: 'not-offered' }, { '1': value('90', '1') }),
      NONE_ENTERED,
      FIRMS
    );
    expect(lines.map(({ own }) => own.offer.kind)).toEqual(['value', 'none', 'none']);
  });

  test('서버가 말한 까닭을 그대로 나눈다', () => {
    const kinds = [
      'no-pass',
      'not-computed',
      'not-opened',
      'floor-rate-excluded',
      'not-offered'
    ].map(
      (state) =>
        ownLines(row({ state }, { '1': { state } }), NONE_ENTERED, FIRMS.slice(0, 1))[0]?.own.offer
    );
    expect(kinds).toEqual([
      { kind: 'locked' },
      { kind: 'not-computed' },
      { kind: 'not-computed' },
      { kind: 'none', byFloorRate: true },
      { kind: 'none', byFloorRate: false }
    ]);
  });

  test('사업장을 등록하지 않은 계정은 전국 값 한 줄이다', () => {
    const lines = ownLines(row(value('90', '9000')), NONE_ENTERED, []);
    expect(lines).toEqual([
      {
        businessId: null,
        name: '',
        own: { entered: null, offer: { kind: 'value', value: { percent: '90.000%', won: '9000' } } }
      }
    ]);
  });

  test('아직 넣지 않은 첫 사업장이 앞에 서고, 직접 고르면 넣은 사업장도 선다', () => {
    const entered = new Map([['1', { percent: '90.000%', won: '9000' }]]);
    const lines = ownLines(
      row({ state: 'not-offered' }, { '1': value('90', '9000'), '2': value('90', '9000') }),
      entered,
      FIRMS
    );
    expect(enteredCount(lines)).toBe(1);
    expect(standingLine(lines, null)?.businessId).toBe('2');
    expect(standingLine(lines, '1')?.businessId).toBe('1');
    // 머리에서 사업장을 바꿔 고른 사업장이 목록에서 빠졌다.
    expect(standingLine(lines, '9')?.businessId).toBe('2');
  });

  test('앞선 사업장의 값이 아직 계산 전이면 넣을 값이 있는 사업장이 먼저 선다', () => {
    const cells = { '1': { state: 'not-computed' }, '2': value('90', '9000') };
    const lines = ownLines(row({ state: 'not-computed' }, cells), NONE_ENTERED, FIRMS);
    expect(standingLine(lines, null)?.businessId).toBe('2');
    const waiting = ownLines(
      row({ state: 'not-computed' }, { '1': cells['1'] }),
      NONE_ENTERED,
      FIRMS.slice(0, 1)
    );
    expect(standingLine(waiting, null)?.businessId).toBe('1');
  });

  test('모두 넣었으면 첫 사업장이 서고 더 넣을 값은 없다', () => {
    const entered = new Map(
      FIRMS.map(({ businessId }) => [businessId, { percent: null, won: null }])
    );
    const lines = ownLines(
      row({ state: 'not-offered' }, { '1': value('90', '1') }),
      entered,
      FIRMS
    );
    expect(canEnter(lines)).toBe(false);
    expect(standingLine(lines, null)?.businessId).toBe('1');
  });

  test('등록한 사업장을 모르는 동안은 값도 읽지 못한 것으로 둔다', () => {
    const retry = () => {};
    expect(unknownOwner({ kind: 'pending' })).toEqual({ kind: 'waiting' });
    expect(unknownOwner({ kind: 'failed', retry })).toEqual({
      kind: 'failed',
      subject: '사업장',
      retry
    });
    expect(unknownOwner({ kind: 'ready' })).toBeNull();
  });
});
