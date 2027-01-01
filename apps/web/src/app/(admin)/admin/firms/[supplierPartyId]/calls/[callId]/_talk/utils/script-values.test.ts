import { describe, expect, test } from 'bun:test';

import { callSheet } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { scriptValues } from './script-values';

const phone = {
  phoneNumber: '042-000-0001',
  confirmedOn: '2027-01-04',
  updatedAt: '2027-01-04T02:00:00Z'
};

describe('대본에 넣는 업체의 사실', () => {
  test('아는 것을 소리 내어 읽는 말로 바꾼다', () => {
    const values = scriptValues(
      callSheet(
        { supplierLabel: '예시푸드', phone: { ...phone, source: { kind: 'web-search' } } },
        {
          closestNextRank: {
            auctionAttemptId: '5',
            openedOn: '2026-11-12',
            organizationLabel: '예시초등학교',
            gapAmount: { amount: '3200.00', currency: 'KRW' }
          }
        }
      )
    );
    expect(values).toMatchObject({
      '담당자 이름': '담당자 1',
      '번호 출처': '인터넷',
      '업체 이름': '예시푸드',
      '가장 가까웠던 공고': '11월 예시초등학교 공고',
      '그 공고의 금액 차이': '3,200원'
    });
  });

  test('번호를 얻은 곳을 직접 적었으면 적은 그대로 읽는다', () => {
    const source = { kind: 'other', text: '지인 소개' } as const;
    expect(scriptValues(callSheet({ phone: { ...phone, source } }))['번호 출처']).toBe('지인 소개');
  });

  test('모르는 것은 비워 둔다', () => {
    const values = scriptValues(
      callSheet(
        { supplierLabel: null, listed: null, phone: { ...phone, source: null } },
        { callers: [], closestNextRank: null }
      )
    );
    expect(Object.values(values).every((value) => value === null)).toBe(true);
  });
});
