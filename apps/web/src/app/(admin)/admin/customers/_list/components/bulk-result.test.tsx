import { afterEach, describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { cleanup, render } from '@testing-library/react';

import type { BulkAccountPassExtensionResult, OperatorCustomerSummary } from '@/api/operator';

import { BulkResult } from './bulk-result';

afterEach(cleanup);

const names = new Map([
  ['7', '이나래'],
  ['8', '홍길동'],
  ['9', '강찬솔']
]);
const customers = [...names.keys()].map((workspaceId) => ({
  workspaceId
})) as unknown as OperatorCustomerSummary[];

function show(items: readonly unknown[]) {
  return render(
    <BulkResult
      result={{ items } as unknown as BulkAccountPassExtensionResult}
      customers={customers}
      nameOf={(customer) => names.get(customer.workspaceId) ?? ''}
      today={Temporal.PlainDate.from('2026-12-12')}
      onClose={() => {}}
    />
  );
}

describe('일괄 연장 결과', () => {
  test('연장한 고객을 이름으로 남기고 결과 제목이 초점을 받는다', () => {
    const screen = show([
      { kind: 'extended', workspaceId: '7' },
      { kind: 'extended', workspaceId: '8' }
    ]);
    const heading = screen.getByRole('heading', { name: '2명 연장했어요' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText('이나래, 홍길동')).toBeTruthy();
  });

  test('앞서 보낸 요청으로 이미 연장된 고객은 이번에 연장했다고 하지 않고 만료일을 말한다', () => {
    const already = { kind: 'already-extended', workspaceId: '8', endsAt: '2027-04-04T15:00:00Z' };
    const screen = show([already]);
    expect(screen.getByRole('heading', { name: '이미 연장했어요' })).toBeTruthy();
    expect(screen.getByText('홍길동 만료일 2027-04-04')).toBeTruthy();
    cleanup();

    const mixed = show([{ kind: 'extended', workspaceId: '7' }, already]);
    expect(mixed.getByRole('heading', { name: '1명 연장했어요' })).toBeTruthy();
    expect(mixed.getByText('이미 연장한 고객 · 홍길동 만료일 2027-04-04')).toBeTruthy();
  });

  test('연장하지 못한 고객은 이름과 까닭을 따로 적고 그 고객 화면으로 잇는다', () => {
    const screen = show([
      { kind: 'extended', workspaceId: '7' },
      { kind: 'not-found', workspaceId: '9' }
    ]);
    expect(screen.getByText('이나래')).toBeTruthy();
    expect(screen.getByText('1명은 연장하지 못했어요')).toBeTruthy();
    const failed = screen.getByRole('link', { name: '강찬솔' });
    expect(failed.getAttribute('href')).toBe('/admin/customers/9');
    expect(failed.closest('li')?.textContent).toContain('고객이 없어요');
  });
});
