import { describe, expect, test } from 'bun:test';

import { leftClock, leftMinutesText } from './left-text';

const MINUTE = 60_000;

describe('남은 시간 글', () => {
  test('남은 분은 올리고 한 시간이 넘으면 시간을 함께 쓴다', () => {
    expect(leftMinutesText(17 * MINUTE + 1)).toBe('18분');
    expect(leftMinutesText(1)).toBe('1분');
    expect(leftMinutesText(60 * MINUTE)).toBe('1시간');
    expect(leftMinutesText(125 * MINUTE)).toBe('2시간 5분');
  });

  test('남은 초는 두 자리로 맞춘다', () => {
    expect(leftClock(17 * MINUTE + 9_000)).toEqual({ minutes: '17분', seconds: '09초' });
    expect(leftClock(-5)).toEqual({ minutes: '0분', seconds: '00초' });
    expect(leftClock(61 * MINUTE)).toEqual({ minutes: '1시간 1분', seconds: '00초' });
  });
});
