import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { AccountPass } from '@/api/operator';
import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { accountStateOf } from './present-account';

const today = Temporal.PlainDate.from('2026-12-30');
const pass = (startsAt: string, endsAt: string, canceledAt: string | null = null) =>
  ({ startsAt, endsAt, canceledAt }) as unknown as AccountPass;

describe('계정 칸', () => {
  test('이어 붙인 이용권은 끊기지 않은 첫 시작부터 이용 중이라고 말한다', () => {
    const passes = [
      pass('2026-03-31T15:00:00Z', '2026-04-30T15:00:00Z'),
      pass('2026-06-14T15:00:00Z', '2026-12-14T15:00:00Z'),
      pass('2026-12-14T15:00:00Z', '2027-06-14T15:00:00Z'),
      pass('2027-06-14T15:00:00Z', '2027-09-14T15:00:00Z', '2026-12-20T01:00:00Z')
    ];
    expect(accountStateOf(customerRow().pass, passes, today)).toEqual({
      running: true,
      text: '이용 중',
      note: '06-15부터'
    });
  });

  test('기간이 끝난 계정은 만료일을 말한다', () => {
    const { pass: summary } = customerRow({
      pass: { state: 'expired', endsAt: '2026-12-20T15:00:00Z' }
    });
    expect(accountStateOf(summary, [], today)).toMatchObject({
      running: false,
      note: '12-20 만료'
    });
  });

  test('운영자가 지금 끈 계정은 끈 시각을, 날짜를 골라 끈 계정은 만료일을 말한다', () => {
    const offAt = (endsAt: string) =>
      accountStateOf(
        customerRow({
          pass: {
            state: 'expired',
            endsAt,
            latestEvent: {
              kind: 'terminated',
              accountPassId: '70',
              occurredAt: '2026-12-28T05:02:00Z',
              previousEndsAt: '2027-01-31T15:00:00Z',
              nextEndsAt: null,
              cancelableUntil: null
            }
          }
        }).pass,
        [],
        today
      ).note;
    expect(offAt('2026-12-28T05:02:00Z')).toBe('12-28 14:02 끔');
    expect(offAt('2026-12-29T15:00:00Z')).toBe('12-29 만료');
  });
});
