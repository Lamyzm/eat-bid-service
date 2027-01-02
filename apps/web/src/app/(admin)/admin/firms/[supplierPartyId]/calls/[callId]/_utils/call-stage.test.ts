import { describe, expect, test } from 'bun:test';

import { callScript } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { callStage } from './call-stage';

const phone = {
  phoneNumber: '042-000-0000',
  source: null,
  confirmedOn: null,
  updatedAt: '2026-12-28T02:00:00Z'
};

describe('통화 화면의 왼쪽 칸', () => {
  test('번호 출처가 비어 있으면 대본보다 먼저 고르게 한다', () => {
    expect(callStage('talk', phone, callScript)).toEqual({ kind: 'phone-source', phone });
    expect(callStage('talk', phone, null).kind).toBe('phone-source');
  });

  test('번호가 없어도 대본을 보인다', () => {
    expect(callStage('talk', null, callScript)).toEqual({ kind: 'talk', script: callScript });
    expect(callStage('talk', null, null)).toEqual({ kind: 'no-script' });
  });

  test('통화 끝을 누르면 출처가 비어 있어도 결과를 적는다', () => {
    expect(callStage('result', phone, callScript)).toEqual({ kind: 'result' });
  });
});
