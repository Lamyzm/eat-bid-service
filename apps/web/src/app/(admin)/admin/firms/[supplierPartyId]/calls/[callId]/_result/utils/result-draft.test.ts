import { describe, expect, test } from 'bun:test';

import {
  dayForResult,
  emptyDraft,
  isWritten,
  promisedDay,
  resultCommand,
  resultEffect,
  type ResultDraft
} from './result-draft';

const TODAY = '2027-01-05';
const blank = emptyDraft(null, TODAY);

describe('다시 연락할 날', () => {
  test('앞날의 약속만 골라 둔 채로 시작한다', () => {
    expect(promisedDay('2027-01-20', TODAY)).toBe('2027-01-20');
    expect(promisedDay(TODAY, TODAY)).toBeNull();
    expect(promisedDay('2027-01-04', TODAY)).toBeNull();
    expect(promisedDay(null, TODAY)).toBeNull();
  });

  test('받지 않았거나 나중에 다시 걸 통화면 내일로 잡는다', () => {
    expect(dayForResult(blank.day, 'no-answer', null, TODAY)).toEqual({
      on: '2027-01-06',
      picked: false
    });
    expect(dayForResult(blank.day, 'later', null, TODAY).on).toBe('2027-01-06');
  });

  test('결과를 잘못 눌렀다가 바꾸면 저절로 잡힌 날도 풀린다', () => {
    const later = dayForResult(blank.day, 'later', null, TODAY);
    expect(dayForResult(later, 'not-interested', null, TODAY)).toEqual({ on: null, picked: false });
  });

  test('직접 고른 날과 이미 잡은 약속은 결과가 바꾸지 않는다', () => {
    const picked = { on: '2027-01-12', picked: true };
    expect(dayForResult(picked, 'later', null, TODAY)).toBe(picked);
    expect(dayForResult(blank.day, 'later', '2027-01-20', TODAY).on).toBe('2027-01-20');
    const none = { on: null, picked: true };
    expect(dayForResult(none, 'no-answer', null, TODAY)).toBe(none);
  });
});

describe('저장할 통화 결과', () => {
  const draft: ResultDraft = {
    ...blank,
    result: 'later',
    difficulties: ['time'],
    day: { on: '2027-01-06', picked: false },
    memo: '  오전에는 바쁨  '
  };

  test('결과를 고르지 않으면 저장할 것이 없다', () => {
    expect(resultCommand(blank)).toBeNull();
  });

  test('메모의 앞뒤 빈칸을 떼고 비었으면 보내지 않는다', () => {
    expect(resultCommand(draft)).toEqual({
      result: 'later',
      difficulties: ['time'],
      memo: '오전에는 바쁨',
      nextContactOn: '2027-01-06'
    });
    expect(resultCommand({ ...draft, memo: '   ' })?.memo).toBeNull();
  });

  test('전화를 거절한 업체에는 다시 연락할 날을 보내지 않는다', () => {
    expect(resultCommand({ ...draft, result: 'refused' })).toEqual({
      result: 'refused',
      difficulties: ['time'],
      memo: '오전에는 바쁨'
    });
  });

  test('번호를 지우는 결과는 저장하기 전에 알린다', () => {
    expect(resultEffect('wrong-number', 'dialled')).toContain('번호가 지워져요');
    expect(resultEffect('refused', 'dialled')).toContain('번호가 지워지고');
    expect(resultEffect('later', 'dialled')).toBeNull();
  });

  test('지울 번호가 없으면 지워진다고 하지 않는다', () => {
    expect(resultEffect('wrong-number', 'none')).toBeNull();
    expect(resultEffect('wrong-number', 'replaced')).toBeNull();
    expect(resultEffect('refused', 'none')).not.toContain('번호');
    expect(resultEffect('refused', 'replaced')).toContain('번호가 지워지고');
  });
});

describe('적은 것이 있는지', () => {
  test('저절로 잡힌 약속만 있으면 적은 것이 없다', () => {
    expect(isWritten(emptyDraft('2027-01-20', TODAY))).toBe(false);
  });

  test('한 칸이라도 적었으면 적은 것이 있다', () => {
    expect(isWritten({ ...blank, memo: '메모' })).toBe(true);
    expect(isWritten({ ...blank, result: 'later' })).toBe(true);
    expect(isWritten({ ...blank, day: { on: null, picked: true } })).toBe(true);
  });
});
