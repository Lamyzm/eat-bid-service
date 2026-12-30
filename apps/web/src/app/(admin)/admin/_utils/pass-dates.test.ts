import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { earliestExpiry, expiresOnOf, previewExpiry } from './pass-dates';

const now = Temporal.Instant.from('2026-12-09T10:00:00Z');

describe('이용권 만료일 셈', () => {
  test('저장된 끝(KST 0시)의 하루 전이 만료일이다', () => {
    expect(expiresOnOf('2027-01-08T15:00:00Z').toString()).toBe('2027-01-08');
  });

  test('낮에 끈 계정의 만료일은 끈 그날이다', () => {
    expect(expiresOnOf('2026-12-30T05:02:00Z').toString()).toBe('2026-12-30');
  });

  test('이용권이 없거나 끝났으면 오늘을 첫날로 N달 뒤 전날이 만료일이다', () => {
    expect(previewExpiry({ now, liveEndsAt: null, months: 1 }).toString()).toBe('2027-01-08');
    expect(previewExpiry({ now, liveEndsAt: '2026-12-01T15:00:00Z', months: 3 }).toString()).toBe(
      '2027-03-08'
    );
  });

  test('살아 있는 이용권은 옛 만료일 다음 날부터 잇는다', () => {
    expect(previewExpiry({ now, liveEndsAt: '2026-12-13T15:00:00Z', months: 3 }).toString()).toBe(
      '2027-03-13'
    );
    expect(earliestExpiry(now, '2026-12-13T15:00:00Z').toString()).toBe('2026-12-14');
  });

  test('말일이 없는 달은 그 달 말일로 맞춘다', () => {
    expect(
      previewExpiry({
        now: Temporal.Instant.from('2027-01-30T16:00:00Z'),
        liveEndsAt: null,
        months: 1
      }).toString()
    ).toBe('2027-02-27');
  });
});
