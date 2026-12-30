import { expect, test } from 'bun:test';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { differingPeriodText } from './last-period';

const lastPass = { accountPassId: '70', months: 3, reason: 'payment', payerName: null } as const;

test('일괄 연장은 지난번 기간이 고른 기간과 다른 고객만 이름과 기간으로 짚는다', () => {
  const customers = [
    customerRow({ workspaceId: '1' }),
    customerRow({ workspaceId: '2', pass: { lastPass: { ...lastPass, months: 12 } } }),
    customerRow({ workspaceId: '3', pass: { lastPass: { ...lastPass, months: null } } })
  ];
  const nameOf = ({ workspaceId }: { readonly workspaceId: string }) => `해들푸드 ${workspaceId}`;
  expect(differingPeriodText(customers, 3, nameOf)).toBe(
    '지난번 기간이 다른 고객 · 해들푸드 2 12달, 해들푸드 3 날짜 지정'
  );
  expect(differingPeriodText(customers.slice(0, 1), 3, nameOf)).toBe('');
});
