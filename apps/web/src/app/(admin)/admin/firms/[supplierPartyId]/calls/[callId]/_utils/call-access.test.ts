import { describe, expect, test } from 'bun:test';

import { callSheet, endedCall, ME, OTHER } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { callAccess } from './call-access';

describe('주소의 통화에 결과를 남길 수 있는지', () => {
  test('내가 통화 중이면 남길 수 있다', () => {
    const sheet = callSheet({
      openCall: { callId: '9', principalId: ME, startedAt: '2027-01-05T02:50:00Z' }
    });
    expect(callAccess(sheet, '9')).toEqual({ kind: 'open' });
  });

  test('결과를 남기지 않고 나온 내 통화는 이어서 적는다', () => {
    const sheet = callSheet({}, { calls: [endedCall('9', { result: null })] });
    expect(callAccess(sheet, '9')).toEqual({ kind: 'open' });
  });

  test('결과를 남긴 통화는 그 결과를 알린다', () => {
    const sheet = callSheet({}, { calls: [endedCall('9', { result: 'later' })] });
    expect(callAccess(sheet, '9')).toEqual({ kind: 'recorded', result: 'later' });
  });

  test('다른 담당자의 통화에는 적지 않는다', () => {
    const talking = callSheet({
      openCall: { callId: '9', principalId: OTHER, startedAt: '2027-01-05T02:50:00Z' }
    });
    const ended = callSheet({}, { calls: [endedCall('9', { principalId: OTHER })] });
    expect(callAccess(talking, '9')).toEqual({ kind: 'others', name: '담당자 2' });
    expect(callAccess(ended, '9')).toEqual({ kind: 'others', name: '담당자 2' });
  });

  test('오래 열려 있어 서버가 싣지 않는 통화도 적을 수 있게 둔다', () => {
    expect(callAccess(callSheet(), '9')).toEqual({ kind: 'open' });
  });
});
