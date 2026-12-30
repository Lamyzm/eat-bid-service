import { describe, expect, test } from 'bun:test';

import { myRow } from '../__fixtures__/opening-day';
import { basePercent } from './base-percent';
import { gapText } from './gap-text';
import { myNotices, type MyEntry } from './my-notices';

const NAMES: Readonly<Record<string, string>> = { 1: '가나푸드', 2: '다라식품', 3: '마바유통' };
const nameOf = (id: string) => NAMES[id] ?? '사업장';
const below = { value: null, belowFloor: true, won: false };

function topOf(rows: Parameters<typeof myNotices>[0], picked: readonly string[] = []) {
  return myNotices(rows, picked, nameOf).get('10')?.top ?? null;
}

const valueOf = (rate: string) => myRow('10', '0', rate).own.value;

describe('한 공고를 대표하는 내 값', () => {
  test('서버가 고른 대표를 쓴다', () => {
    const rows = [
      myRow('10', '1', '90.2000'),
      myRow('10', '2', '90.4000', { representative: true })
    ];
    expect(topOf(rows)?.firm).toBe('다라식품');
  });

  test('사업장을 좁혀 대표가 빠지면 낙찰, 하한 위 최저, 하한미달 최고 차례로 고른다', () => {
    const rows = [
      myRow('10', '1', null, { own: { ...below, value: valueOf('89.0000') } }),
      myRow('10', '2', '90.4000'),
      myRow('10', '3', '90.3000'),
      myRow('10', '4', '90.1000', { representative: true })
    ];
    expect(topOf(rows, ['1', '2', '3'])?.firm).toBe('마바유통');
    expect(topOf(rows, ['1'])?.firm).toBe('가나푸드');
  });

  test('넣었지만 금액을 모르는 공고는 내 공고이고 그릴 값이 없다', () => {
    const found = myNotices([myRow('10', '1', null)], [], nameOf).get('10');
    expect(found).toEqual({ entries: [], top: null });
  });

  test('eatbid 추천은 셋째 자리에서 버린다', () => {
    const rate = { value: '90.1239', unit: 'percentage-points' as const };
    const rows = [
      myRow('10', '1', '90.2000', {
        replay: {
          state: 'value',
          value: { rate, amount: { amount: '9012390', currency: 'KRW' } },
          modelId: 'k2',
          won: false,
          inSample: false
        }
      })
    ];
    expect(topOf(rows)?.recommended?.text).toBe('90.123%');
  });
});

describe('낙찰과의 차이를 말한다', () => {
  const entry: MyEntry = {
    businessId: '1',
    firm: '가나푸드',
    rate: basePercent('90.3500'),
    submittedWon: '9035000',
    awardedWon: '9020000',
    belowFloor: false,
    won: false,
    recommended: null
  };
  const award = basePercent('90.2000');

  test('적은 글끼리 뺀 %p와 위아래를 말한다', () => {
    expect(gapText(entry, award)).toBe('낙찰보다 0.150%p 위');
    expect(gapText({ ...entry, rate: basePercent('90.1000') }, award)).toBe(
      '낙찰보다 0.100%p 아래'
    );
  });

  test('셋째 자리까지 같으면 원 차이를 말한다', () => {
    const same = { ...entry, rate: basePercent('90.2001') };
    expect(gapText({ ...same, submittedWon: '9020012' }, award)).toBe('낙찰보다 12원 위');
    expect(gapText({ ...same, submittedWon: '9020000' }, award)).toBe('낙찰과 같은 금액');
    expect(gapText({ ...same, submittedWon: null }, award)).toBeNull();
  });

  test('낙찰과 하한미달은 차이 대신 그 말을 쓴다', () => {
    expect(gapText({ ...entry, won: true }, award)).toBe('낙찰');
    expect(gapText({ ...entry, belowFloor: true }, award)).toBe('하한미달');
  });
});
