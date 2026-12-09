import { describe, expect, test } from 'bun:test';
import {
  operatorFirmV1Operations,
  type OperatorRecentFirmsV1Response
} from '@eatbid/contracts/api/v1/operator';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import {
  listOperatorRecentFirmsWith,
  recordOperatorRecentFirmWith,
  searchOperatorFirmsWith
} from './firms';

const recent: OperatorRecentFirmsV1Response = {
  firms: [
    {
      supplierPartyId: '7701',
      supplierLabel: '가나식품',
      businessNumber: '9000000016',
      viewedAt: '2026-12-05T03:00:00Z'
    }
  ]
};

function requestDouble(
  inputs: unknown[],
  outcome: { readonly status?: number; readonly response?: unknown } = {}
): ContractRequest {
  return Object.assign(
    async (input: unknown) => {
      inputs.push(input);
      if (outcome.status !== undefined) {
        throw new HttpProblemError({
          type: 'about:blank',
          title: 'test',
          status: outcome.status,
          code: 'FORBIDDEN',
          requestId: 'test-request'
        } as never);
      }
      return outcome.response ?? recent;
    },
    { isProblem: (error: unknown): error is HttpProblemError => error instanceof HttpProblemError }
  ) as ContractRequest;
}

describe('운영자 업체 adapter', () => {
  test('검색어를 계약 query로 실어 업체 검색 operation을 부르고 취소 신호를 넘긴다', async () => {
    const inputs: unknown[] = [];
    const signal = new AbortController().signal;
    await searchOperatorFirmsWith(requestDouble(inputs, { response: { firms: [] } }), {
      q: '가나식품',
      signal
    });
    expect(inputs[0]).toMatchObject({
      operation: operatorFirmV1Operations.searchOperatorFirms,
      query: { q: '가나식품' },
      signal
    });
  });

  test('한 글자 검색어는 서버에 보내기 전에 계약이 거절한다', async () => {
    const inputs: unknown[] = [];
    const failure = await searchOperatorFirmsWith(requestDouble(inputs), { q: '가' }).then(
      () => null,
      (error: unknown) => error
    );
    expect(failure).not.toBeNull();
    expect(inputs).toEqual([]);
  });

  test('최근 본 업체는 운영자가 아니라는 403을 실패가 아니라 forbidden 결과로 돌려준다', async () => {
    expect(await listOperatorRecentFirmsWith(requestDouble([]))).toEqual({
      kind: 'firms',
      response: recent
    });
    expect(await listOperatorRecentFirmsWith(requestDouble([], { status: 403 }))).toEqual({
      kind: 'forbidden'
    });
  });

  test('고른 업체 남기기는 업체 번호를 경로에 싣는다', async () => {
    const inputs: unknown[] = [];
    expect(
      await recordOperatorRecentFirmWith(requestDouble(inputs), { supplierPartyId: '7701' })
    ).toEqual(recent);
    expect(inputs[0]).toMatchObject({
      operation: operatorFirmV1Operations.recordOperatorRecentFirm,
      path: { supplierPartyId: '7701' }
    });
  });
});
