import { describe, expect, test } from 'bun:test';
import {
  operatorAccountSeatV1Operations,
  operatorCustomerV1Operations
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import {
  addOperatorAccountSeatWith,
  getOperatorAccountSeatsWith,
  getOperatorSeatCustomerWith,
  listOperatorSeatsWith,
  removeOperatorAccountSeatWith
} from './account-seats';

const operations = operatorAccountSeatV1Operations;

/** 모든 요청에 같은 답을 주고 받은 요청을 남긴다. */
function answering(answer: (operation: unknown) => unknown) {
  const inputs: { readonly operation: unknown; readonly [key: string]: unknown }[] = [];
  const request = Object.assign(
    async (input: { readonly operation: unknown }) => {
      inputs.push(input);
      return answer(input.operation);
    },
    { isProblem: () => false }
  ) as unknown as ContractRequest;
  return { inputs, request };
}

const failing = (status: number) =>
  Object.assign(
    async () => {
      throw { status };
    },
    { isProblem: () => true }
  ) as unknown as ContractRequest;

describe('자리 넣기와 빼기', () => {
  test('고른 칸 하나를 지역 하나와 품목 하나로 보낸다', async () => {
    const { inputs, request } = answering(() => 'saved');
    await addOperatorAccountSeatWith(request, {
      workspaceId: '12',
      areaCodeValueId: '15653',
      item: '육류'
    });
    expect(inputs).toEqual([
      {
        operation: operations.addOperatorAccountSeats,
        path: { workspaceId: '12' },
        body: { areaCodeValueIds: ['15653'], items: ['육류'] }
      }
    ]);
  });

  test('뺄 때는 고객과 그 자리 번호만 보낸다', async () => {
    const { inputs, request } = answering(() => 'saved');
    await removeOperatorAccountSeatWith(request, { workspaceId: '12', accountSeatId: '9' });
    expect(inputs).toEqual([
      {
        operation: operations.removeOperatorAccountSeat,
        path: { workspaceId: '12', accountSeatId: '9' }
      }
    ]);
  });
});

describe('자리 목록 읽기', () => {
  test('시도 전체로 열린 공고 수를 함께 묻고, 그 수가 없는 옛 서버의 답도 그대로 받는다', async () => {
    const old = { auctionCounts: { areas: [{ areaCodeValueId: '153', auctionCount: 12 }] } };
    const { inputs, request } = answering(() => old);
    expect<unknown>(await listOperatorSeatsWith(request, {})).toEqual({
      kind: 'seats',
      response: old
    });
    expect(inputs).toEqual([
      expect.objectContaining({
        operation: operations.listOperatorSeats,
        query: { include: 'whole-sido' }
      })
    ]);
  });
});

describe('자리 읽기의 예상된 실패', () => {
  test('권한이 없으면 볼 수 없음이고, 그 밖의 실패는 그대로 던진다', async () => {
    expect(await listOperatorSeatsWith(failing(403), {})).toEqual({ kind: 'forbidden' });
    await expect((async () => listOperatorSeatsWith(failing(503), {}))()).rejects.toEqual({
      status: 503
    });
  });

  test('자리를 모르는 옛 서버의 404는 고객 화면을 막지 않는다', async () => {
    expect(await getOperatorAccountSeatsWith(failing(404), { workspaceId: '12' })).toBeNull();
    await expect(
      (async () => getOperatorAccountSeatsWith(failing(500), { workspaceId: '12' }))()
    ).rejects.toEqual({ status: 500 });
  });

  test('고르고 들어온 고객은 이름과 사업장 지역을 함께 읽고, 없는 고객과 권한 없음을 가린다', async () => {
    const name = { kind: 'operator', text: '홍길동' };
    const { request } = answering((operation) =>
      operation === operatorCustomerV1Operations.getOperatorCustomer
        ? { name }
        : { businesses: ['지역'] }
    );
    expect<unknown>(await getOperatorSeatCustomerWith(request, { workspaceId: '12' })).toEqual({
      kind: 'customer',
      name,
      businessAreas: ['지역']
    });
    const at = (status: number) =>
      getOperatorSeatCustomerWith(failing(status), { workspaceId: '12' });
    expect(await at(404)).toEqual({ kind: 'not-found' });
    expect(await at(403)).toEqual({ kind: 'forbidden' });
  });
});
