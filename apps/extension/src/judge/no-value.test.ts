import { describe, expect, test } from 'bun:test';

import { canonicalDecimal, floorRate, Temporal } from '@eatbid/domain';

import { notOfferedText, noValueReasonText, noValueWords } from './no-value';

const TODAY = Temporal.PlainDate.from('2026-12-31');

describe('추천이 없는 까닭의 글', () => {
  test('하한율 88%일 때만 그 까닭을 말하고, 다른 하한율이나 모르는 하한율에는 사전 제목만 쓴다', () => {
    expect(notOfferedText('88.000')).toBe('하한율 88% 공고는 값이 없어요');
    expect(notOfferedText('87.745')).toBe('이 공고는 값을 드리지 않아요');
    expect(notOfferedText(null)).toBe('이 공고는 값을 드리지 않아요');
    expect(noValueReasonText('not-computed', '88.000')).toBe('아직 계산 전이에요');
    expect(noValueReasonText('floor-rate-excluded', '88.000')).toBe('하한율 88% 공고는 값이 없어요');
  });

  test('큰 자리에는 짧은 말을, 아래 줄에는 까닭이나 만료일을 쓴다', () => {
    expect(noValueWords({ code: 'value.not-yet', schoolName: '가온중학교' }, TODAY)).toEqual({ word: '계산 전', line: null });
    expect(noValueWords({ code: 'value.not-offered', schoolName: null, floorRate: floorRate(canonicalDecimal('88.000', 3)) }, TODAY)).toEqual({ word: '값 없음', line: '하한율 88% 공고는 값이 없어요' });
    expect(noValueWords({ code: 'value.pass-waiting' }, TODAY)).toEqual({ word: '이용권 없음', line: null });
    expect(noValueWords({ code: 'value.pass-ended', expiresOn: Temporal.PlainDate.from('2026-12-15') }, TODAY)).toEqual({ word: '이용권 만료', line: '만료일 12-15' });
  });
});
