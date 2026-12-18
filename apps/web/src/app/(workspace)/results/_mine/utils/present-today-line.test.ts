import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentTodayLine } from './present-today-line';

const rows = myLedgerRows(['101', '102', '103', '104']);

describe('머리 오늘 개찰 줄', () => {
  test('오늘 결과가 들어온 공고 수와 명단을 기다리는 공고 수를 센다', () => {
    expect(presentTodayLine({ rows, now: RESULTS_NOW, queued: 0 })).toEqual({
      sentence: '결과 5건 들어옴',
      pending: 2
    });
  });

  test('멈춘 동안 받아 둔 결과는 같은 문장 끝에 붙는다', () => {
    expect(presentTodayLine({ rows, now: RESULTS_NOW, queued: 1 }).sentence).toBe(
      '결과 5건 들어옴 · 새 결과 1건'
    );
  });

  test('오늘 개찰한 공고가 없으면 문장을 비운다', () => {
    expect(presentTodayLine({ rows: [], now: RESULTS_NOW, queued: 0 })).toEqual({
      sentence: '',
      pending: 0
    });
  });
});
