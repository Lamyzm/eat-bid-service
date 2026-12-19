import { Temporal } from '@eatbid/domain';
import { describe, expect, test } from 'bun:test';

import type { OperatorTask } from '@/api/operator';
import { asOfText, lastContactText, taskRow } from './present-task';

const today = Temporal.PlainDate.from('2026-12-11');
const customer = {
  workspaceId: '12',
  name: { kind: 'operator' as const, text: '청솔푸드' },
  lastContact: null
};

describe('할 일 줄의 말', () => {
  test('계산 시각은 KST 날·시각으로 적는다', () => {
    expect(asOfText('2026-12-10T23:02:00Z', today)).toBe('12-11 08:02 기준');
  });

  test('마지막 연락은 날짜와 연락 방법이고, 없으면 줄표다', () => {
    expect(lastContactText(null, today)).toBe('–');
    expect(lastContactText({ writtenAt: '2026-12-09T05:00:00Z', channel: 'message' }, today)).toBe(
      '12-09 · 문자·카톡'
    );
  });

  test('새 고객은 등록 시각과 같은 사업자번호 고객 수를 적고 고객 화면으로 간다', () => {
    const row = taskRow(
      {
        kind: 'new-customer',
        customer,
        registeredAt: '2026-12-09T23:00:00Z',
        sameNumberCustomerCount: 1
      },
      today
    );
    expect(row).toMatchObject({
      name: '청솔푸드',
      who: '고객 12',
      content: '같은 사업자번호 다른 고객 1곳',
      date: '등록 12-10 08:00',
      href: '/admin/customers/12'
    });
  });

  test('새 고객 내용은 같은 사업자번호 뒤에 함께 넣은 고객을 잇고, 대상이 셀 수 없으면 지역을 정하라고 쓴다', () => {
    const base = { kind: 'new-customer' as const, customer, registeredAt: '2026-12-09T23:00:00Z' };
    const top = {
      customer: {
        workspaceId: '5',
        name: { kind: 'operator' as const, text: '오뚜기' },
        standing: 'active' as const
      },
      registeredBusinessId: '51',
      businessNumber: '1248100998',
      label: null,
      sharedCount: 41,
      ownAttemptCount: 212,
      counterpartAttemptCount: 60,
      ownBasis: 'bids' as const,
      counterpartBasis: 'bids' as const,
      lastSharedOn: '2026-12-08'
    };
    expect(
      taskRow(
        {
          ...base,
          sameNumberCustomerCount: 1,
          shared: { state: 'counted', top, otherCount: 1, uncountableCount: 0 }
        },
        today
      ).content
    ).toBe(
      '같은 사업자번호 다른 고객 1곳 · 오뚜기(이용 중) 투찰 60건 중 41건(68%)을 이 고객과 함께 넣음 · 다른 고객 1곳'
    );
    expect(
      taskRow({ ...base, sameNumberCustomerCount: 0, shared: { state: 'uncountable' } }, today)
        .content
    ).toBe('넣을 지역을 정하면 볼 수 있어요');
    expect(
      taskRow(
        {
          ...base,
          sameNumberCustomerCount: 0,
          shared: { state: 'counted', top: null, otherCount: 0, uncountableCount: 0 }
        },
        today
      ).content
    ).toBe('함께 넣은 고객이 없어요');
  });

  test('만료일은 끝의 KST 날 하루 전이고, 남은 날이나 지난 날을 붙인다', () => {
    const row = taskRow({ kind: 'expiring', customer, endsAt: '2026-12-15T15:00:00Z' }, today);
    expect(row.date).toBe('만료 12-15 · 4일 남음');
    expect(
      taskRow({ kind: 'expiring', customer, endsAt: '2026-12-11T15:00:00Z' }, today).date
    ).toBe('만료 12-11 · 오늘');
    expect(taskRow({ kind: 'expired', customer, endsAt: '2026-12-05T15:00:00Z' }, today).date).toBe(
      '만료 12-05 · 6일 지남'
    );
  });

  test('지역 정할 사업장은 상호가 없으면 고객 이름을 먼저 쓰고 사업자번호를 뒤에 두며, 업체가 둘이면 넣을 지역 판이 아니라 고객 화면으로 간다', () => {
    const task: OperatorTask = {
      kind: 'unset-area',
      customer: { ...customer, workspaceId: '9' },
      registeredBusinessId: '31',
      businessNumber: '1248100998',
      businessLabel: null,
      supplier: 'unobserved',
      registeredAt: '2026-12-08T15:30:00Z'
    };
    expect(taskRow(task, today)).toMatchObject({
      name: '청솔푸드',
      who: '사업장 124-81-00998 · 고객 9',
      content: '투찰 기록에서 아직 못 찾음',
      date: '등록 12-09',
      href: '/admin/customers/9#business-areas'
    });
    expect(taskRow({ ...task, businessLabel: '청솔식자재' }, today)).toMatchObject({
      name: '청솔식자재',
      who: '청솔푸드 · 고객 9'
    });
    expect(
      taskRow({ ...task, customer: { ...task.customer, name: { kind: 'unnamed' } } }, today)
    ).toMatchObject({ name: '124-81-00998', who: '고객 9' });
    expect(taskRow({ ...task, supplier: 'conflict' }, today)).toMatchObject({
      content: 'eaT 업체가 둘',
      href: '/admin/customers/9'
    });
  });

  test('다시 연락은 지난 날 수나 오늘을 붙이고, 업체가 고객 사업장이면 그 고객을 이름 뒤에 쓴다', () => {
    const firm = {
      supplierPartyId: '77',
      label: '오뚜기축산',
      ourCustomers: [{ workspaceId: '12', name: customer.name }],
      ourCustomerCount: 1,
      lastContact: null
    };
    const late = taskRow(
      { kind: 'follow-up', target: { kind: 'firm', firm }, nextContactOn: '2026-12-08' },
      today
    );
    expect(late).toMatchObject({
      name: '오뚜기축산',
      who: '업체 · 고객 12의 사업장',
      date: '다시 연락 12-08 · 3일 지남',
      overdue: true,
      href: '/admin/firms/77'
    });
    const due = taskRow(
      { kind: 'follow-up', target: { kind: 'customer', customer }, nextContactOn: '2026-12-11' },
      today
    );
    expect(due).toMatchObject({ date: '다시 연락 12-11 · 오늘', overdue: false });
    expect(
      taskRow(
        {
          kind: 'follow-up',
          target: {
            kind: 'firm',
            firm: { ...firm, label: null, ourCustomers: [], ourCustomerCount: 0 }
          },
          nextContactOn: '2026-12-10'
        },
        today
      )
    ).toMatchObject({ name: '상호 없음', who: '업체' });
  });

  test('이름 없는 고객과 상호 여럿인 고객의 이름', () => {
    expect(
      taskRow(
        {
          kind: 'expired',
          customer: { ...customer, name: { kind: 'unnamed' } },
          endsAt: '2026-12-05T15:00:00Z'
        },
        today
      ).name
    ).toBe('이름 없음');
    expect(
      taskRow(
        {
          kind: 'expired',
          customer: {
            ...customer,
            name: { kind: 'business', label: '함안식자재', otherBusinessCount: 2 }
          },
          endsAt: '2026-12-05T15:00:00Z'
        },
        today
      ).name
    ).toBe('함안식자재 외 2');
  });

  test('줄 끝 단추 글은 그 일을 말한다 — 업체가 둘인 사업장은 지역보다 업체를 먼저 정한다', () => {
    const base = { customer, registeredAt: '2026-12-09T23:00:00Z' };
    expect(
      taskRow({ kind: 'new-customer', ...base, sameNumberCustomerCount: 0 }, today).action
    ).toBe('이용권 발급');
    expect(
      taskRow({ kind: 'expiring', customer, endsAt: '2026-12-16T15:00:00Z' } as OperatorTask, today)
        .action
    ).toBe('연장');
    expect(
      taskRow({ kind: 'expired', customer, endsAt: '2026-12-01T15:00:00Z' } as OperatorTask, today)
        .action
    ).toBe('다시 발급');
    const unset = {
      kind: 'unset-area',
      ...base,
      registeredBusinessId: '31',
      businessNumber: '1248100998',
      businessLabel: null,
      supplier: 'unobserved'
    } as OperatorTask;
    expect(taskRow(unset, today).action).toBe('지역 정하기');
    expect(taskRow({ ...unset, supplier: 'conflict' } as OperatorTask, today).action).toBe(
      '업체 고르기'
    );
    expect(
      taskRow(
        { kind: 'follow-up', target: { kind: 'customer', customer }, nextContactOn: '2026-12-11' },
        today
      ).action
    ).toBe('연락 기록 남기기');
  });

  test('새 고객을 세었는데 함께 넣은 고객이 없으면 그 사실을 쓰고, 옛 서버라 요약이 없으면 줄표다', () => {
    const base = {
      kind: 'new-customer' as const,
      customer,
      registeredAt: '2026-12-09T23:00:00Z',
      sameNumberCustomerCount: 0
    };
    expect(
      taskRow(
        { ...base, shared: { state: 'counted', top: null, otherCount: 0, uncountableCount: 0 } },
        today
      ).content
    ).toBe('함께 넣은 고객이 없어요');
    expect(taskRow(base, today).content).toBe('–');
  });
});
