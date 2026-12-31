import { describe, expect, test } from 'bun:test';

import { fieldAgainst, settledAttempt, baseAgrees, displayRate, fillReady, fillResult, serverWonDigits, type OurValue } from './amount-fill';
import { bidRateOf, eatBidRate, truncatedRate, wonDigits } from './eat-amount';
import type { EatAmountField } from './eat-amount';
import type { EatPageReading } from './eat-page';

const OURS: OurValue = { bidNo: 'E261204-702470-0', amount: '3532994', rate: '89.2170' };
const FIELD: EatAmountField = { contract: 'total', editable: true, value: '0', text: '0', bidRate: null };
const READING: EatPageReading = {
  screen: 'bid',
  bidNo: 'E261204-702470-0',
  firm: { businessNumber: '9000000016', name: '해들푸드' },
  ability: { able: true },
  amount: { baseAmount: '3960000', field: FIELD },
  submission: { kind: 'none' },
};
const withField = (field: Partial<EatAmountField> | null): EatPageReading => ({
  ...READING,
  amount: { baseAmount: '3960000', field: field === null ? null : { ...FIELD, ...field } },
});

describe('eaT 투찰률 표시와 같은 셈', () => {
  test('eaT처럼 금액 ÷ 기초가격 × 100을 소수 셋째 자리에서 버린다', () => {
    expect(eatBidRate('3532994', '3960000')).toBe('89.217');
    // 소수 넷째 자리 %(89.2175)로 올림한 금액도 eaT에는 89.217로 보인다.
    expect(eatBidRate('3533013', '3960000')).toBe('89.217');
    // eaT는 숫자를 그대로 글자로 써 끝의 0이 보이지 않는다.
    expect(eatBidRate('3564000', '3960000')).toBe('90');
    expect(eatBidRate('3532994', '0')).toBeNull();
  });

  test('우리 %도 셋째 자리에서 버리고 끝의 0을 걷는다', () => {
    expect(truncatedRate('89.2175')).toBe('89.217');
    expect(truncatedRate('89.2100')).toBe('89.21');
    expect(truncatedRate('가')).toBeNull();
  });

  test('칸 값과 표시 글자를 원 단위 숫자로 읽는다', () => {
    expect(wonDigits('3,532,994')).toBe('3532994');
    expect(wonDigits('0')).toBe('0');
    expect(wonDigits('')).toBeNull();
    expect(wonDigits('3,532.5')).toBeNull();
    expect(bidRateOf('(연습 투찰률 : 89.217%)')).toBe('89.217');
    expect(bidRateOf('')).toBeNull();
  });

  test('Server 금액은 소수가 0일 때만 eaT 칸에 넣을 원 단위 숫자다', () => {
    expect(serverWonDigits('3532994.00')).toBe('3532994');
    expect(serverWonDigits('3532994.50')).toBeNull();
  });
});

describe('기초금액이 eaT 기초가격과 같은지', () => {
  test('같은 식(올림)에 eaT 기초가격을 넣어 같은 금액이 나오면 같다', () => {
    expect(baseAgrees('3532994', '3960000', '89.2170')).toBe(true);
    expect(baseAgrees('3533013', '3960000', '89.2175')).toBe(true);
  });

  test('금액이 한 원이라도 다르거나 기초가격이 다르면 다르다', () => {
    expect(baseAgrees('3532993', '3960000', '89.2170')).toBe(false);
    expect(baseAgrees('3532994', '3970000', '89.2170')).toBe(false);
    // 부가세를 뺀 기초가격처럼 다른 값이면 넣지 않는다.
    expect(baseAgrees('3532994', '3600000', '89.2170')).toBe(false);
  });

  test('패널의 %는 eaT가 보일 값이다', () => {
    expect(displayRate({ bidNo: OURS.bidNo, amount: '3533013', rate: '89.2175' }, READING)).toBe('89.217');
    expect(displayRate({ bidNo: OURS.bidNo, amount: '3533013', rate: '89.2175' }, null)).toBe('89.217');
  });
});

describe('금액 넣기 단추를 켤지(ADR 0077 조건 2·5)', () => {
  test('입찰 화면·같은 공고번호·넣을 수 있음·총액 칸·같은 기초가격이면 켠다', () => {
    expect(fillReady(READING, OURS)).toBe(true);
  });

  test('하나라도 어긋나면 끈다', () => {
    expect(fillReady({ ...READING, bidNo: 'E261204-702471-0' }, OURS)).toBe(false);
    expect(fillReady({ ...READING, screen: 'view-only' }, OURS)).toBe(false);
    expect(fillReady({ ...READING, ability: { able: false, reason: '마감' } }, OURS)).toBe(false);
    expect(fillReady({ ...READING, ability: null }, OURS)).toBe(false);
    expect(fillReady(withField(null), OURS)).toBe(false);
    expect(fillReady(withField({ contract: 'unit-price' }), OURS)).toBe(false);
    expect(fillReady(withField({ editable: false }), OURS)).toBe(false);
    expect(fillReady({ ...READING, amount: { baseAmount: '3970000', field: FIELD } }, OURS)).toBe(false);
    expect(fillReady({ ...READING, amount: { baseAmount: null, field: FIELD } }, OURS)).toBe(false);
    expect(fillReady(null, OURS)).toBe(false);
  });
});

describe('칸과 추천을 견준 결과를 무엇으로 보일지(#1309, PDR-0047)', () => {
  const attempt = (outcome: 'done' | 'refused' | 'unknown') => ({ bidNo: OURS.bidNo, amount: OURS.amount, outcome });
  const entered = withField({ value: '3532994', text: '3532994', bidRate: '89.217' });
  const filled = { state: 'filled', fieldAmount: '3532994', gap: null } as const;

  test('누르지 않았어도 칸에 금액이 있으면 견주고, 비었거나 쓸 수 없는 칸은 견주지 않는다', () => {
    expect(fieldAgainst(entered, OURS, undefined)).toEqual(filled);
    expect(fieldAgainst(entered, OURS, { ...attempt('done'), bidNo: 'E261204-702471-0' })).toEqual(filled);
    expect(fieldAgainst(READING, OURS, undefined)).toBeNull();
    expect(fieldAgainst(READING, OURS, { ...attempt('done'), bidNo: 'E261204-702471-0' })).toBeNull();
    expect(fieldAgainst({ ...entered, bidNo: 'E261204-702471-0' }, OURS, undefined)).toBeNull();
    // 단가로 적는 칸의 금액은 총액 추천과 견줄 수 없다.
    expect(fieldAgainst(withField({ contract: 'unit-price', value: '1200', text: '1200' }), OURS, undefined)).toBeNull();
    expect(fieldAgainst(withField({ editable: false, value: '3541000', text: '3541000' }), OURS, undefined)).toBeNull();
  });

  test('끝낸 넣기는 빈 칸과도 대조하고, 거절되면 칸이 추천과 같을 때만 못 넣었다는 말을 거둔다', () => {
    expect(fieldAgainst(entered, OURS, attempt('done'))).toEqual(filled);
    expect(fieldAgainst(READING, OURS, attempt('done'))).toEqual({ state: 'differs', fieldAmount: '0', gap: { side: 'below', won: '3,532,994원' } });
    expect(fieldAgainst(withField({ value: '3541000', text: '3541000', bidRate: '89.419' }), OURS, attempt('refused'))).toEqual({ state: 'failed' });
    expect(fieldAgainst(entered, OURS, attempt('refused'))).toEqual(filled);
  });

  test('답을 모르는 넣기는 칸 값이 부탁한 금액일 때만 들어간 것이다', () => {
    expect(fieldAgainst(entered, OURS, attempt('unknown'))).toEqual(filled);
    // 칸 값은 들어갔는데 투찰률 표시가 안 바뀌었다. 못 넣은 것이 아니라 다르게 들어간 것이다.
    expect(fieldAgainst(withField({ value: '3532994', text: '3532994' }), OURS, attempt('unknown'))?.state).toBe('differs');
    expect(fieldAgainst(READING, OURS, attempt('unknown'))).toEqual({ state: 'failed' });
    expect(fieldAgainst(null, OURS, attempt('unknown'))).toEqual({ state: 'failed' });
  });

  test('답을 모르던 넣기는 들어간 것을 한 번 보면 끝낸 넣기로 굳고, 뒤에 칸을 고치면 다르게 넣은 것이다', () => {
    const settled = settledAttempt(entered, attempt('unknown'));
    expect(settled).toEqual(attempt('done'));
    expect(fieldAgainst(withField({ value: '3541000', text: '3541000', bidRate: '89.419' }), OURS, settled)?.state).toBe('differs');
    expect(settledAttempt(READING, attempt('unknown'))).toEqual(attempt('unknown'));
    expect(settledAttempt({ ...entered, bidNo: 'E261204-702471-0' }, attempt('unknown'))).toEqual(attempt('unknown'));
    expect(settledAttempt(entered, attempt('refused'))).toEqual(attempt('refused'));
    expect(settledAttempt(entered, undefined)).toBeUndefined();
  });

  test('같은 공고라도 사업장이 바뀌어 금액이 다르면 앞의 실패를 붙이지 않는다', () => {
    expect(fieldAgainst(READING, { ...OURS, amount: '3489830' }, attempt('refused'))).toBeNull();
  });
});

describe('넣은 뒤 다시 읽기(ADR 0077 조건 4)', () => {
  test('칸 값·화면 글자·투찰률 표시가 모두 우리 값이면 들어간 것이다', () => {
    expect(fillResult(withField({ value: '3532994', text: '3532994', bidRate: '89.217' }), OURS))
      .toEqual({ state: 'filled', fieldAmount: '3532994', gap: null });
  });

  test('글자만 바뀌고 칸 값이 그대로면 다르다 — eaT는 칸 값으로 투찰한다', () => {
    expect(fillResult(withField({ value: '0', text: '3532994', bidRate: '89.217' }), OURS)).toMatchObject({ state: 'differs', fieldAmount: '0' });
  });

  test('투찰률 표시가 비었거나 다르면 다르다', () => {
    expect(fillResult(withField({ value: '3532994', text: '3532994', bidRate: null }), OURS).state).toBe('differs');
    expect(fillResult(withField({ value: '3532994', text: '3532994', bidRate: '89.218' }), OURS).state).toBe('differs');
  });

  test('사용자가 다른 금액을 치면 그 금액과 함께 다르다고 한다', () => {
    expect(fillResult(withField({ value: '3541000', text: '3541000', bidRate: '89.419' }), OURS))
      .toEqual({ state: 'differs', fieldAmount: '3541000', gap: { side: 'above', won: '8,006원' } });
  });

  test('다른 공고 화면이면 칸을 읽지 않는다', () => {
    expect(fillResult({ ...withField({ value: '3532994', text: '3532994', bidRate: '89.217' }), bidNo: 'E261204-702471-0' }, OURS))
      .toEqual({ state: 'differs', fieldAmount: null, gap: null });
  });
});
