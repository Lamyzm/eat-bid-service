import { describe, expect, test } from 'bun:test';

import { callFirm, callListResponse } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { pickedFirm } from './picked-firm';
import { presentCallList } from './present-call-list';

const NOBODY: ReadonlySet<string> = new Set();
const list = (...ids: readonly string[]) =>
  presentCallList(callListResponse({ firms: ids.map((id) => callFirm(id)) }));
const [second] = list('2');
const secondAtTwo = { firm: second!, at: 2 };

/** 시험이 읽기 쉽게 업체의 번호만 남긴다. */
const read = (
  firms: Parameters<typeof pickedFirm>[0],
  wantedId: string | null,
  last: Parameters<typeof pickedFirm>[1]['last'],
  leaving: ReadonlySet<string>,
  reread = true
) => {
  const picked = pickedFirm(firms, { wantedId, reread, last, leaving });
  switch (picked.kind) {
    case 'shown':
      return { shown: picked.firm.id, at: picked.at };
    case 'gone':
      return { gone: picked.firm.id, next: picked.next.id };
    case 'awaiting':
      return 'awaiting';
    case 'none':
      return null;
  }
};

describe('위 칸에 펼칠 업체', () => {
  test('주소에 적힌 업체를 펴고, 없으면 첫 업체를 편다', () => {
    expect(read(list('1', '2'), '2', null, NOBODY)).toEqual({ shown: '2', at: 2 });
    expect(read(list('1', '2'), null, null, NOBODY)).toEqual({ shown: '1', at: 1 });
    expect(read(list('1', '2'), '9', null, NOBODY)).toEqual({ shown: '1', at: 1 });
  });

  test('다른 담당자가 순서를 바꾸거나 앞에 담아도 펼친 업체는 그대로다', () => {
    expect(read(list('2', '1'), null, secondAtTwo, NOBODY)).toEqual({ shown: '2', at: 1 });
    expect(read(list('3', '1', '2'), null, secondAtTwo, NOBODY)).toEqual({ shown: '2', at: 3 });
  });

  test('다른 담당자가 펼친 업체를 빼면 다른 업체로 바꾸지 않고 빠졌다고 알린다', () => {
    expect(read(list('1', '3'), null, secondAtTwo, NOBODY)).toEqual({ gone: '2', next: '3' });
    expect(read(list('1'), '2', secondAtTwo, NOBODY)).toEqual({ gone: '2', next: '1' });
  });

  test('직접 뺐으면 그 자리로 올라온 업체를 편다', () => {
    const leaving = new Set(['2']);
    expect(read(list('1', '3'), '2', secondAtTwo, leaving)).toEqual({ shown: '3', at: 2 });
    expect(read(list('1'), '2', secondAtTwo, leaving)).toEqual({ shown: '1', at: 1 });
  });

  test('주소가 바뀐 뒤 다시 읽기 전에는 앞서 펼친 업체나 첫 업체를 대신 펴지 않는다', () => {
    expect(read(list('1', '2'), '9', secondAtTwo, NOBODY, false)).toBe('awaiting');
    expect(read(list('1', '2'), '9', null, NOBODY, false)).toBe('awaiting');
    expect(read(list('1', '2', '9'), '9', secondAtTwo, NOBODY)).toEqual({ shown: '9', at: 3 });
    expect(read(list('1', '2'), '9', secondAtTwo, NOBODY)).toEqual({ shown: '2', at: 2 });
  });

  test('담은 업체가 없으면 펼 업체도 없다', () => {
    expect(read([], null, secondAtTwo, NOBODY)).toBeNull();
  });
});
