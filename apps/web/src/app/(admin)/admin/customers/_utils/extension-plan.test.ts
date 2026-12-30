import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { differingLastPeriods, extendActionOf } from './extension-plan';

const today = Temporal.PlainDate.from('2026-12-30');
const lastPass = {
  accountPassId: '70',
  months: 3,
  reason: 'payment',
  payerName: '홍길동'
} as const;

describe('한 번 누름 연장', () => {
  test('지난번 기간과 사유를 그대로 쓰고 입금자를 잇는다', () => {
    expect(extendActionOf(customerRow(), today)).toEqual({
      kind: 'extend',
      plan: { months: 3, reason: 'payment', payerName: '홍길동' }
    });
  });

  test('마지막 줄의 입금자가 비어 있으면 그 앞에 적은 입금자를 잇는다', () => {
    const target = customerRow({ pass: { lastPass: { ...lastPass, payerName: null } } });
    expect(extendActionOf(target, today)).toMatchObject({ plan: { payerName: '홍길동' } });
  });

  test('만료된 계정도 지난번 기간으로 연장한다', () => {
    const expired = customerRow({ pass: { state: 'expired' } });
    expect(extendActionOf(expired, today)).toMatchObject({ kind: 'extend', plan: { months: 3 } });
  });

  test('지난번이 날짜로 준 기간이거나 시범·무료면 고객 화면에서 고르게 한다', () => {
    const plans = [
      { ...lastPass, months: null },
      { ...lastPass, reason: 'pilot' as const },
      { ...lastPass, reason: 'free' as const }
    ].map((last) => extendActionOf(customerRow({ pass: { lastPass: last } }), today));
    expect(plans).toEqual([null, null, null]);
  });

  test('켠 적 없는 계정은 연장하지 않는다', () => {
    const never = customerRow({ pass: { state: 'none', endsAt: null, lastPass: null } });
    expect(extendActionOf(never, today)).toBeNull();
  });
});

describe('오늘 연장한 줄', () => {
  const event = {
    kind: 'extended',
    accountPassId: '71',
    occurredAt: '2026-12-30T01:00:00Z',
    previousEndsAt: '2027-01-31T15:00:00Z',
    nextEndsAt: '2027-04-30T15:00:00Z',
    cancelableUntil: '2027-01-06T01:00:00Z'
  } as const;

  test('오늘 이어 붙인 줄은 취소할 이용권 줄을 알려 준다', () => {
    expect(extendActionOf(customerRow({ pass: { latestEvent: event } }), today)).toEqual({
      kind: 'cancel',
      extension: { kind: 'extended', accountPassId: '71' }
    });
  });

  test('만료된 계정을 연장해 서버가 새로 켠 것으로 남긴 줄도 취소할 수 있다', () => {
    const granted = { ...event, kind: 'granted', previousEndsAt: null } as const;
    expect(extendActionOf(customerRow({ pass: { latestEvent: granted } }), today)).toMatchObject({
      kind: 'cancel',
      extension: { kind: 'granted' }
    });
  });

  test('취소 기한이 없거나 어제 한 일이거나 취소·해지 기록이면 연장 단추로 돌아간다', () => {
    const events = [
      { ...event, cancelableUntil: null },
      // 한국 시각으로 12-29 23:59다.
      { ...event, occurredAt: '2026-12-29T14:59:00Z' },
      { ...event, kind: 'canceled' as const },
      { ...event, kind: 'terminated' as const }
    ];
    for (const latestEvent of events) {
      expect(extendActionOf(customerRow({ pass: { latestEvent } }), today)?.kind).toBe('extend');
    }
  });
});

test('일괄 연장은 지난번 기간이 고른 기간과 다른 고객만 짚는다', () => {
  const customers = [
    customerRow({ workspaceId: '1' }),
    customerRow({ workspaceId: '2', pass: { lastPass: { ...lastPass, months: 12 } } }),
    customerRow({ workspaceId: '3', pass: { lastPass: { ...lastPass, months: null } } })
  ];
  expect(differingLastPeriods(customers, 3)).toEqual([
    { workspaceId: '2', months: 12 },
    { workspaceId: '3', months: null }
  ]);
});
