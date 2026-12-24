import { describe, expect, test } from 'bun:test';

import type { ContractRequest } from '../_transport/request-contract';
import { listIntakeFeedGroupWith, listIntakeFeedWith, WHOLE_FEED } from './read-national-board';

const ARRIVED_AT = '2026-11-23T02:00:00.123456Z';
const page = { groups: [], total: 0, before: null, meta: { asOf: '2026-11-23T02:01:00Z' } };

/** 물은 query를 적고 준 응답을 돌려준다. */
function requestDouble(response: unknown) {
  const queries: unknown[] = [];
  const request = Object.assign(
    async (input: { readonly query?: unknown }) => {
      queries.push(input.query);
      return response;
    },
    { isProblem: () => false }
  ) as unknown as ContractRequest;
  return { request, queries };
}

describe('전국 현황판 목록 읽기', () => {
  test('거르지 않은 첫 쪽은 담은 결과 수집의 시각만 묻고, 다음 쪽은 앞 쪽의 시각만 더한다', async () => {
    const { request, queries } = requestDouble(page);
    await listIntakeFeedWith(request, WHOLE_FEED, { before: null });
    await listIntakeFeedWith(request, WHOLE_FEED, { before: ARRIVED_AT });
    expect(queries).toEqual([
      { include: ['collected'] },
      { include: ['collected'], before: ARRIVED_AT }
    ]);
  });

  test('갈래와 시도와 시군구를 고르면 함께 묻고, 답에 어느 조건인지 적는다', async () => {
    const { request, queries } = requestDouble(page);
    const input = { kind: 'results', sido: '612', sigungus: ['801', '802'] } as const;
    const read = await listIntakeFeedWith(request, input, { before: null });
    expect(queries).toEqual([
      { kind: 'results', sido: '612', sigungu: ['801', '802'], include: ['collected'] }
    ]);
    expect(read.asked).toEqual(input);
  });

  test('묶음의 나머지는 받은 시각의 글자 그대로와 마지막 줄 뒤를 묻는다', async () => {
    const group = { kind: 'notices', arrivedAt: ARRIVED_AT, count: 9, rows: [] };
    const { request, queries } = requestDouble({ ...page, groups: [group] });
    const input = { ...WHOLE_FEED, kind: 'notices', arrivedAt: ARRIVED_AT } as const;
    expect(await listIntakeFeedGroupWith(request, input, { after: '107' })).toEqual(group as never);
    expect(queries).toEqual([{ kind: 'notices', group: ARRIVED_AT, after: '107' }]);
  });

  test('그사이 사라진 묶음은 null이다', async () => {
    const { request } = requestDouble(page);
    const input = { ...WHOLE_FEED, kind: 'notices', arrivedAt: ARRIVED_AT } as const;
    expect(await listIntakeFeedGroupWith(request, input, { after: '107' })).toBeNull();
  });
});
