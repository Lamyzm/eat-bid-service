import { describe, expect, test } from 'bun:test';

import { listBusiness } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { businessFlagsOf } from './present-business';

const named = { workspaceId: '9', operatorName: '김가온' };
const unnamed = { workspaceId: '11', operatorName: null };

describe('사업장에서 살펴볼 것', () => {
  test('같은 번호를 등록한 고객은 운영자가 붙인 이름으로, 없으면 상호가 아니라 고객 번호로 짚는다', () => {
    const textOf = (customers: Parameters<typeof listBusiness>[0]) =>
      businessFlagsOf(listBusiness(customers))[0]?.text;
    expect(textOf({ sameNumberCustomers: [named] })).toBe('김가온도 등록');
    expect(textOf({ sameNumberCustomers: [unnamed] })).toBe('고객 11도 등록');
    expect(textOf({ sameNumberCustomers: [named, unnamed] })).toBe('김가온 외 1명도 등록');
  });

  test('배포가 겹치는 동안 옛 서버가 이름을 싣지 않으면 고객 번호로 짚는다', () => {
    const [flag] = businessFlagsOf({ status: 'learned', sameNumberWorkspaceIds: ['9'] });
    expect(flag?.text).toBe('고객 9도 등록');
  });

  test('투찰 기록을 못 찾았거나 업체가 둘이면 확인할 것으로 말한다', () => {
    const flags = (['unobserved', 'conflict', 'expired'] as const).map((status) =>
      businessFlagsOf(listBusiness({ status })).map((flag) => flag.text)
    );
    expect(flags).toEqual([['투찰 기록 못 찾음'], ['eaT 업체가 둘'], []]);
  });
});
