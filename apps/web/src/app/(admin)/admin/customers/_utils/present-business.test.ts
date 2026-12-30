import { describe, expect, test } from 'bun:test';

import { listBusiness } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import { businessFlagsOf } from './present-business';

const nameOf = (workspaceId: string) => (workspaceId === '9' ? '가나푸드' : null);

describe('사업장에서 살펴볼 것', () => {
  test('같은 번호를 등록한 고객이 화면에 있으면 이름으로, 없으면 고객 번호로 짚는다', () => {
    const textOf = (ids: readonly string[]) =>
      businessFlagsOf(listBusiness({ sameNumberWorkspaceIds: [...ids] }), nameOf)[0]?.text;
    expect(textOf(['9'])).toBe('가나푸드도 등록');
    expect(textOf(['11'])).toBe('고객 11도 등록');
    expect(textOf(['9', '11', '12'])).toBe('가나푸드 외 2명도 등록');
  });

  test('값이 나가지 않는 까닭은 갈색으로 말한다', () => {
    const flags = (['unobserved', 'conflict', 'expired'] as const).map((status) =>
      businessFlagsOf(listBusiness({ status }), () => null).map((flag) => flag.text)
    );
    expect(flags).toEqual([['투찰 기록 못 찾음'], ['eaT 업체가 둘'], []]);
  });
});
