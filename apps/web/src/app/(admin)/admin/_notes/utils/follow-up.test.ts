import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import {
  draftFollowUpChoice,
  draftFollowUpPick,
  followUpChoice,
  followUpPicks,
  followUpStanding,
  initialFollowUpPick,
  untouchedFollowUp
} from './follow-up';

const today = Temporal.PlainDate.from('2026-12-10');

describe('다시 연락할 날짜 선택', () => {
  test('잡힌 날이 앞날이면 그대로가 처음 골라져 있고 날 비우기도 고를 수 있다', () => {
    const standing = followUpStanding('2026-12-12', today);
    expect(standing.kind).toBe('ahead');
    expect(initialFollowUpPick(standing)).toBe('keep');
    expect(followUpPicks(standing)).toEqual(['keep', 'plus3', 'plus7', 'pick', 'clear']);
  });

  test('잡힌 날이 오늘이거나 지났으면 그대로가 없고 아무것도 골라져 있지 않다', () => {
    for (const on of ['2026-12-10', '2026-12-08']) {
      const standing = followUpStanding(on, today);
      expect(standing.kind).toBe('due');
      expect(initialFollowUpPick(standing)).toBeNull();
      expect(followUpPicks(standing)).not.toContain('keep');
    }
  });

  test('잡힌 날이 없으면 비울 날도 없어 그대로가 정하지 않음으로 맨 끝에 온다', () => {
    const standing = followUpStanding(null, today);
    expect(followUpPicks(standing)).toEqual(['plus3', 'plus7', 'pick', 'keep']);
  });

  test('+3일·+7일은 오늘부터 세고, 날짜 선택는 날을 골라야 값이 된다', () => {
    expect(followUpChoice('plus3', today, null)).toEqual({ kind: 'set', on: '2026-12-13' });
    expect(followUpChoice('plus7', today, null)).toEqual({ kind: 'set', on: '2026-12-17' });
    expect(followUpChoice('pick', today, null)).toBeNull();
    expect(followUpChoice('pick', today, Temporal.PlainDate.from('2026-12-24'))).toEqual({
      kind: 'set',
      on: '2026-12-24'
    });
    expect(followUpChoice('clear', today, null)).toEqual({ kind: 'clear' });
    expect(followUpChoice(null, today, null)).toBeNull();
  });

  test('아직 고르지 않은 날 칸은 잡힌 날의 처음 칸을 따르고, 오늘이거나 지났으면 고를 때까지 남기지 못한다', () => {
    const ahead = followUpStanding('2026-12-12', today);
    const due = followUpStanding('2026-12-08', today);
    expect(draftFollowUpPick(untouchedFollowUp, ahead)).toBe('keep');
    expect(draftFollowUpChoice(untouchedFollowUp, ahead, today, false)).toEqual({ kind: 'keep' });
    expect(draftFollowUpPick(untouchedFollowUp, due)).toBeNull();
    expect(draftFollowUpChoice(untouchedFollowUp, due, today, false)).toBeNull();
    expect(draftFollowUpChoice({ pick: 'plus3', chosen: null }, due, today, false)).toEqual({
      kind: 'set',
      on: '2026-12-13'
    });
  });

  test('날 칸이 닫힌 업체는 고른 것과 상관없이 날을 그대로 둔다', () => {
    const due = followUpStanding('2026-12-08', today);
    expect(draftFollowUpChoice(untouchedFollowUp, due, today, true)).toEqual({ kind: 'keep' });
  });
});
