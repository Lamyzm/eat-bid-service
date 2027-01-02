import { describe, expect, test } from 'bun:test';

import type { OperatorCallFirm } from '@/api/operator-calls';
import {
  callFirm,
  callListResponse,
  OTHER,
  TODAY
} from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { presentCallList } from '@/app/(admin)/admin/firms/_call-list/utils/present-call-list';

import { nextFirmAfter } from './next-firm';

const nextOf = (id: string, ...firms: OperatorCallFirm[]) => {
  const next = nextFirmAfter(presentCallList(callListResponse({ firms })), id, TODAY);
  return next.kind === 'firm' ? next.firm.id : null;
};

describe('이어서 전화할 업체', () => {
  test('지금 업체의 바로 다음이다', () => {
    expect(nextOf('1', callFirm('1'), callFirm('2'), callFirm('3'))).toBe('2');
  });

  test('끝까지 없으면 맨 앞부터 이어서 찾는다', () => {
    expect(nextOf('3', callFirm('1'), callFirm('2'), callFirm('3'))).toBe('1');
  });

  test('지금 전화할 수 없는 업체는 건너뛴다', () => {
    expect(
      nextOf(
        '1',
        callFirm('1'),
        callFirm('2', { phone: null }),
        callFirm('3', { declined: true }),
        callFirm('4', { holder: { principalId: OTHER, throughOn: '2027-01-07' } }),
        callFirm('5')
      )
    ).toBe('5');
  });

  test('오늘 이미 연락했거나 나중에 연락하기로 한 업체는 건너뛴다', () => {
    expect(
      nextOf(
        '1',
        callFirm('1'),
        callFirm('2', {
          lastContact: {
            kind: 'call',
            result: 'no-answer',
            at: '2027-01-05T01:00:00Z',
            principalId: OTHER
          }
        }),
        callFirm('3', { nextContactOn: '2027-01-20' }),
        callFirm('4', { nextContactOn: TODAY })
      )
    ).toBe('4');
  });

  test('지금 업체만 남았으면 없다', () => {
    expect(nextOf('1', callFirm('1'))).toBeNull();
  });

  test('지금 업체가 목록에서 빠졌으면 맨 앞부터 찾는다', () => {
    expect(nextOf('9', callFirm('1'), callFirm('2'))).toBe('1');
  });
});
