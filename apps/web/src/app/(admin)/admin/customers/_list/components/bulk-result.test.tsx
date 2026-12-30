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
      { kind: 'already-extended', workspaceId: '8' }
    ]);
    const heading = screen.getByRole('heading', { name: '2곳 연장했어요' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText('이나래, 홍길동')).toBeTruthy();
  });

  test('연장하지 못한 고객은 이름과 까닭을 따로 적고 그 고객 화면으로 잇는다', () => {
    const screen = show([
      { kind: 'extended', workspaceId: '7' },
      { kind: 'not-found', workspaceId: '9' }
    ]);
    expect(screen.getByText('이나래')).toBeTruthy();
    expect(screen.getByText('1곳은 연장하지 못했어요')).toBeTruthy();
    const failed = screen.getByRole('link', { name: '강찬솔' });
    expect(failed.getAttribute('href')).toBe('/admin/customers/9');
    expect(failed.closest('li')?.textContent).toContain('고객이 없어요');
  });
});
