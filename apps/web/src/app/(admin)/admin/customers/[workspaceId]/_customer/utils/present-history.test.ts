import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import type { OperatorCustomerChange } from '@/api/operator';
import { accountPassAfter } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { historyEntriesOf } from './present-history';

const today = Temporal.PlainDate.from('2026-12-30');
type Source = Parameters<typeof historyEntriesOf>[0];

const entriesOf = (source: Partial<Source>) =>
  historyEntriesOf({
    board: { ...accountPassAfter(), events: [] },
    slotChanges: [],
    accountChanges: [],
    areaNameOf: () => null,
    businessLabelOf: (id) => (id === '700' ? '해들푸드' : null),
    today,
    ...source
  });

describe('이용권과 칸 이력', () => {
  test('이용권·칸 수·사업장 기록을 새것부터 한 목록으로 합친다', () => {
    const entries = entriesOf({
      board: accountPassAfter(),
      slotChanges: [
        { slots: 6, previousSlots: 5, changedAt: '2026-12-30T02:00:00Z', actorPrincipalId: '1' }
      ],
      accountChanges: [
        {
          kind: 'business-registered',
          registeredBusinessId: '700',
          businessNumber: '1112233330',
          occurredAt: '2026-12-29T02:00:00Z'
        } as OperatorCustomerChange
      ]
    });
    expect(entries.map(({ title, actor }) => [title, actor])).toEqual([
      ['사업장 칸 5 → 6', '운영자'],
      ['연장 · 3달 · 입금', '운영자'],
      ['사업장 등록', '고객']
    ]);
  });

  test('사업장 기록은 상호와 번호를 함께 쓰고, 이미 뺀 사업장은 번호만 쓴다', () => {
    const registered = (registeredBusinessId: string) =>
      ({
        kind: 'business-registered',
        registeredBusinessId,
        businessNumber: '1112233330',
        occurredAt: '2026-12-29T02:00:00Z'
      }) as OperatorCustomerChange;
    const detailOf = (id: string) => entriesOf({ accountChanges: [registered(id)] })[0]?.detail;
    expect(detailOf('700')).toBe('해들푸드 111-22-33330');
    expect(detailOf('701')).toBe('111-22-33330');
  });

  test('계정을 켜며 함께 정한 칸 수는 켜기 줄에 붙고 따로 한 줄을 만들지 않는다', () => {
    const board = accountPassAfter({ kind: 'granted', previousEndsAt: null });
    const entries = entriesOf({
      board,
      slotChanges: [
        {
          slots: 4,
          previousSlots: null,
          changedAt: board.events[0]!.occurredAt,
          actorPrincipalId: '1'
        }
      ]
    });
    expect(entries.map((entry) => entry.title)).toEqual(['계정 켜기 · 3달 · 입금 · 4칸']);
    expect(entries[0]?.detail).toBe('만료일 2027-04-30 · 입금자 홍길동');
  });

  test('취소는 서버가 기한을 붙인 기간에만 두고, 이어 붙인 기간은 시작 전까지라고 말한다', () => {
    const board = accountPassAfter();
    const [pass] = board.passes;
    const cancelOf = (cancelableUntil: string | null) =>
      entriesOf({ board: { ...board, passes: [{ ...pass!, cancelableUntil }] } })[0]?.cancel ??
      null;
    expect(cancelOf(null)).toBeNull();
    expect(cancelOf(pass!.startsAt)?.deadline).toBe('시작 전까지');
    expect(cancelOf('2026-12-30T15:00:00Z')).toEqual({ accountPassId: '71', deadline: '오늘 안' });
  });

  test('같은 정정이라도 끈 기록은 끄는 사유로 읽고 취소를 두지 않는다', () => {
    const [entry] = entriesOf({
      board: accountPassAfter({
        kind: 'terminated',
        reason: 'refund',
        payerName: null,
        nextEndsAt: '2026-12-30T15:00:00Z'
      })
    });
    expect(entry).toMatchObject({
      title: '계정 끄기 · 환불',
      detail: '만료일 12-30',
      cancel: null
    });
  });
});
