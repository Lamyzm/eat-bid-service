import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import {
  initialPassPeriod,
  passActionText,
  passCommandOf,
  type PassFormValues
} from './present-pass';

const now = Temporal.Instant.from('2026-12-12T03:00:00Z');
const today = Temporal.PlainDate.from('2026-12-12');
const grant = { now, liveEndsAt: null };
const filled: PassFormValues = {
  term: { period: '1', until: null },
  reason: 'payment',
  payerName: '  김청솔 ',
  memo: '   '
};

describe('발급·연장 폼의 셈', () => {
  test('기간·사유를 다 고르면 입금자는 다듬고 빈 메모는 빼서 명령을 만든다', () => {
    expect(passCommandOf(filled, grant, false)).toEqual({
      length: { kind: 'months', months: 1 },
      reason: 'payment',
      payerName: '김청솔'
    });
  });

  test('사유가 없거나, 직접인데 날이 없거나, 막힌 폼이면 명령이 없다', () => {
    expect(passCommandOf({ ...filled, reason: null }, grant, false)).toBeNull();
    expect(
      passCommandOf({ ...filled, term: { period: 'until', until: null } }, grant, false)
    ).toBeNull();
    expect(passCommandOf(filled, grant, true)).toBeNull();
  });

  test('직접 고른 만료일은 그 날까지의 명령이고 단추 글에 달 수가 없다', () => {
    const term = { period: 'until', until: Temporal.PlainDate.from('2027-02-01') } as const;
    expect(passCommandOf({ ...filled, term }, grant, false)?.length).toEqual({
      kind: 'until',
      expiresOn: '2027-02-01'
    });
    expect(passActionText(term, grant, '이용권 발급', today)).toBe(
      '이용권 발급 · 만료일 2027-02-01'
    );
  });

  test('단추 글은 새 만료일이 정해지기 전에는 동사만, 정해지면 달 수와 만료일을 말한다', () => {
    expect(passActionText({ period: null, until: null }, grant, '연장', today)).toBe('연장');
    expect(passActionText({ period: '3', until: null }, grant, '연장', today)).toBe(
      '3달 연장 · 만료일 2027-03-11'
    );
  });

  test('지난번 기간이 칩 하나와 같을 때만 그 칩을 고른 채 펼친다', () => {
    expect(initialPassPeriod(6)).toBe('6');
    expect(initialPassPeriod(2)).toBeNull();
    expect(initialPassPeriod(null)).toBeNull();
  });
});
