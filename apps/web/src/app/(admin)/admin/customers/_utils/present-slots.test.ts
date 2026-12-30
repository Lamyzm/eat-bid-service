import { describe, expect, test } from 'bun:test';

import {
  overCountOf,
  slotCountText,
  slotReadingText,
  slotSegmentsOf,
  slotUseText
} from './present-slots';

describe('사업장 칸 글', () => {
  test('칸 수를 정한 계정은 등록 수와 칸 수를 함께, 정하지 않은 계정은 등록 수만 보인다', () => {
    expect(slotCountText({ slots: 5, used: 6 })).toBe('6/5');
    expect(slotCountText({ slots: null, used: 4 })).toBe('4곳');
  });

  test('칸 수를 정하지 않은 계정은 몇 곳을 등록해도 초과가 아니다', () => {
    expect(overCountOf({ slots: null, used: 50 })).toBe(0);
    expect(overCountOf({ slots: 5, used: 5 })).toBe(0);
    expect(overCountOf({ slots: 5, used: 6 })).toBe(1);
  });

  test('고르는 칸 수가 등록 수보다 작으면 초과를, 크거나 같으면 빈 칸을 말한다', () => {
    expect(slotUseText({ slots: 2, used: 3 })).toBe('등록 3곳 · 1곳 초과');
    expect(slotUseText({ slots: 3, used: 3 })).toBe('등록 3곳 · 빈 칸 없음');
    expect(slotUseText({ slots: 5, used: 3 })).toBe('등록 3곳 · 빈 칸 2');
    expect(slotUseText({ slots: null, used: 3 })).toBe('등록 3곳');
  });

  test('읽어 주는 글은 빗금 없이 두 수를 따로 말한다', () => {
    expect(slotReadingText({ slots: 5, used: 6 })).toBe('등록한 사업장 6곳, 칸 수 5');
    expect(slotReadingText({ slots: null, used: 4 })).toBe('등록한 사업장 4곳, 칸 수 정하지 않음');
  });
});

const kinds = (slots: number, used: number) =>
  slotSegmentsOf(slots, used).map((segment) => `${segment.kind}:${segment.weight}`);

describe('사업장 칸 막대 조각', () => {
  test('쓴 칸, 빈 칸, 넘은 칸의 차례로 한 칸씩 나눈다', () => {
    expect(kinds(3, 2)).toEqual(['used:1', 'used:1', 'empty:1']);
    expect(kinds(2, 3)).toEqual(['used:1', 'used:1', 'over:1']);
    expect(kinds(1, 0)).toEqual(['empty:1']);
  });

  test('스무 칸이 넘으면 종류마다 한 조각으로 합치고 폭은 칸 수를 따른다', () => {
    expect(kinds(30, 25)).toEqual(['used:25', 'empty:5']);
    expect(kinds(20, 23)).toEqual(['used:20', 'over:3']);
  });
});
