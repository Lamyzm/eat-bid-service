import { describe, expect, test } from 'bun:test';

import { bidValueFact, compatibilityFact, matchBusiness, panelNoticeFact, panelTodayFact, passFact, sessionFact } from './server-facts';

const ACCOUNT = { displayName: '시험 계정', maskedEmail: 't***@example.com' };
const BUSINESSES = {
  businesses: [
    { businessId: '41', businessNumber: '9000000016', registeredAt: '2026-12-01T00:00:00Z', supplier: { kind: 'linked', supplierPartyId: '4101' }, location: null, supplierLabel: '해들푸드' },
    { businessId: '42', businessNumber: '9000000035', registeredAt: '2026-12-01T00:00:00Z', supplier: { kind: 'unobserved' }, location: null },
  ],
};

describe('세션 사실', () => {
  test('세 상태와 실패를 가른다', () => {
    expect(sessionFact({ status: 200, body: { state: 'unauthenticated' } })).toEqual({ kind: 'signed-out' });
    expect(sessionFact({ status: 401, body: null })).toEqual({ kind: 'signed-out' });
    expect(sessionFact({ status: 200, body: { state: 'uninitialized', account: ACCOUNT } })).toEqual({ kind: 'needs-setup', account: 't***@example.com' });
    expect(sessionFact({
      status: 200,
      body: { state: 'active', account: ACCOUNT, principalId: '1', workspace: { workspaceId: '1', name: '워크스페이스', role: 'owner' } },
    })).toEqual({ kind: 'signed-in', account: 't***@example.com' });
    expect(sessionFact({ status: 0, body: null })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(sessionFact({ status: 200, body: { state: 'active' } })).toEqual({ kind: 'unavailable', referenceId: null });
  });
});

describe('오늘 넣을 공고', () => {
  test('옛 서버의 404, 실패, 모르는 모양을 가른다', () => {
    const BUILD = { buildId: '1', sourceReleaseId: null, calcVersion: 'v1', computedAt: '2026-12-31T00:30:00Z', coverage: 'complete' as const, regionScheme: null };
    const body = { day: '2026-12-31', total: 0, notices: [], meta: { asOf: '2026-12-31T00:42:00Z', calculationVersion: 'panel-today-1', snapshotBuild: BUILD, firmRoundBuild: BUILD } };
    expect(panelTodayFact({ status: 404, body: null })).toEqual({ kind: 'unsupported' });
    expect(panelTodayFact({ status: 503, body: null })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(panelTodayFact({ status: 200, body: { ...body, total: '0' } })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(panelTodayFact({ status: 200, body })).toMatchObject({ kind: 'answered' });
  });
});

describe('등록 사업장 맞추기', () => {
  test('사업자번호 열 자리가 정확히 같은 등록 하나와 맞추고 우리 숫자 id만 낸다', () => {
    // 계정의 사업장 전부를 함께 낸다. 사업자번호는 싣지 않는다.
    const businesses = [{ businessId: '41', label: '해들푸드' }, { businessId: '42', label: null }];
    expect(matchBusiness({ status: 200, body: BUSINESSES }, '9000000016')).toEqual({ kind: 'matched', businessId: '41', label: '해들푸드', businesses });
    expect(matchBusiness({ status: 200, body: BUSINESSES }, '9000000035')).toEqual({ kind: 'matched', businessId: '42', label: null, businesses });
    expect(matchBusiness({ status: 200, body: BUSINESSES }, '1234567890')).toEqual({ kind: 'unregistered' });
  });

  test('실패는 등록 안 됨으로 바꾸지 않는다', () => {
    expect(matchBusiness({ status: 401, body: null }, '9000000016')).toEqual({ kind: 'signed-out' });
    expect(matchBusiness({ status: 403, body: null }, '9000000016')).toEqual({ kind: 'forbidden' });
    expect(matchBusiness({ status: 503, body: null }, '9000000016')).toEqual({ kind: 'unavailable', referenceId: null });
    expect(matchBusiness({ status: 200, body: { businesses: 'x' } }, '9000000016')).toEqual({ kind: 'unavailable', referenceId: null });
  });
});

describe('공고 값 사실', () => {
  test('계약 모양의 답만 받고 나머지는 상태 번호로 가른다', () => {
    expect(bidValueFact({ status: 200, body: { state: 'auction-not-found' } })).toEqual({ kind: 'answered', response: { state: 'auction-not-found' } });
    expect(bidValueFact({ status: 200, body: { state: 'evaluated' } })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(bidValueFact({ status: 401, body: null })).toEqual({ kind: 'signed-out' });
    expect(bidValueFact({ status: 403, body: null })).toEqual({ kind: 'forbidden' });
    expect(bidValueFact({ status: 404, body: { status: 404, code: 'NOT_FOUND' } })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(bidValueFact({ status: 0, body: null })).toEqual({ kind: 'unavailable', referenceId: null });
  });
});

describe('확장 버전 사실', () => {
  test('서버가 update-required라고 분명히 답한 때만 막는다', () => {
    expect(compatibilityFact({ status: 200, body: { verdict: 'update-required', minimumVersion: '0.2.0' } })).toEqual({ kind: 'update-required' });
    expect(compatibilityFact({ status: 200, body: { verdict: 'supported', minimumVersion: '0.2.0' } })).toEqual({ kind: 'supported' });
  });

  test('끊김·옛 서버의 404·모르는 모양은 막지 않는다', () => {
    expect(compatibilityFact({ status: 0, body: null })).toEqual({ kind: 'supported' });
    expect(compatibilityFact({ status: 404, body: { code: 'NOT_FOUND' } })).toEqual({ kind: 'supported' });
    expect(compatibilityFact({ status: 200, body: { verdict: 'blocked' } })).toEqual({ kind: 'supported' });
  });
});

describe('실패의 참조 번호', () => {
  test('서버가 Problem 꼴로 답했으면 요청 번호를 참조 번호로 남기고 아니면 비운다', () => {
    const problem = { type: 'https://eatbid.kr/problems/internal', title: '서버 오류', status: 503, code: 'DEPENDENCY_UNAVAILABLE', requestId: 'req-7f3a' };
    expect(bidValueFact({ status: 503, body: problem })).toEqual({ kind: 'unavailable', referenceId: 'req-7f3a' });
    expect(sessionFact({ status: 503, body: problem })).toEqual({ kind: 'unavailable', referenceId: 'req-7f3a' });
    expect(bidValueFact({ status: 503, body: { requestId: 'req-7f3a' } })).toEqual({ kind: 'unavailable', referenceId: null });
  });
});

describe('공고 기록 사실', () => {
  test('계약 모양의 답만 받고, 이 operation이 없는 옛 서버의 404와 실패를 가른다', () => {
    expect(panelNoticeFact({ status: 200, body: { state: 'no-pass' } })).toEqual({ kind: 'answered', response: { state: 'no-pass' } });
    expect(panelNoticeFact({ status: 404, body: null })).toEqual({ kind: 'unsupported' });
    for (const status of [0, 401, 403, 503]) expect(panelNoticeFact({ status, body: null })).toEqual({ kind: 'unavailable', referenceId: null });
    expect(panelNoticeFact({ status: 200, body: { state: 'opened' } })).toEqual({ kind: 'unavailable', referenceId: null });
  });
});

describe('이용권 기간 사실', () => {
  test('계약 모양의 이용권 칸만 받고 실패와 모르는 모양은 확인 못 함으로 둔다', () => {
    const pass = { state: 'active', expiresOn: '2026-12-15', endingSoon: true } as const;
    expect(passFact({ status: 200, body: { businesses: [], pass } })).toEqual(pass);
    expect(passFact({ status: 200, body: { businesses: [], pass: { state: 'none' } } })).toEqual({ state: 'none' });
    expect(passFact({ status: 503, body: null })).toEqual({ state: 'unknown' });
    expect(passFact({ status: 200, body: { pass: { state: 'active' } } })).toEqual({ state: 'unknown' });
  });
});
