import { beforeEach, describe, expect, mock, test } from 'bun:test';

import type {
  OperatorBusinessArea,
  OperatorCustomerListRead,
  OperatorSeatCustomerRead,
  OperatorSeatsRead
} from '@/api/operator';

import { BUSAN, CHANGWON, GIMHAE, GYEONGNAM, areaOf, seatsResponse } from './__fixtures__/seats';

let board: OperatorSeatsRead;
let customer: OperatorSeatCustomerRead;
let asked: string[];
let unplaced: () => Promise<OperatorCustomerListRead>;
let askedLists: unknown[];
mock.module('@/api/operator/server', () => ({
  listOperatorSeatsFromServer: async () => board,
  listOperatorCustomersFromServer: async (input: unknown) => {
    askedLists.push(input);
    return await unplaced();
  },
  getOperatorSeatCustomerFromServer: async (workspaceId: string) => {
    asked.push(workspaceId);
    return customer;
  }
}));

const { loadSeats } = await import('./load-seats');

const HONG = { kind: 'operator', text: '홍길동' } as const;
const business = (
  registeredBusinessId: string,
  source: OperatorBusinessArea['source'],
  ...areas: readonly { readonly code: string; readonly label: string | null }[]
): OperatorBusinessArea => ({
  registeredBusinessId,
  source,
  eligibilityAreas: areas.map((area) => areaOf(area.code, area.label ?? area.code))
});

beforeEach(() => {
  board = { kind: 'seats', response: seatsResponse() };
  customer = { kind: 'customer', name: HONG, businessAreas: [] };
  asked = [];
  askedLists = [];
  unplaced = async () => ({ kind: 'forbidden' });
});

async function loaded(input: Parameters<typeof loadSeats>[0]) {
  const load = await loadSeats(input);
  if (load.kind !== 'seats') throw new Error('자리를 읽지 못함');
  return load;
}

describe('자리 화면의 첫 자료', () => {
  test('고객을 고르지 않았으면 고객을 묻지 않는다', async () => {
    const load = await loaded({ workspaceId: null, areaCodeValueId: null });
    expect(load.customer).toBeNull();
    expect(load.initialQuery).toBe('');
    expect(asked).toEqual([]);
  });

  test('맡은 지역이 없는 고객을 고객 목록의 `지역 없음`과 같은 거르기로 함께 읽는다', async () => {
    const load = await loaded({ workspaceId: null, areaCodeValueId: null });
    expect(askedLists).toEqual([{ state: 'no-area', sort: 'name' }]);
    expect(load.unplaced).toEqual({ kind: 'forbidden' });
  });

  test('맡은 지역이 없는 고객을 읽지 못해도 자리 표는 연다', async () => {
    unplaced = async () => {
      throw new Error('읽지 못함');
    };
    const load = await loaded({ workspaceId: null, areaCodeValueId: null });
    expect(load.unplaced).toBeNull();
    expect(load.initial.kind).toBe('seats');
  });

  test('투찰한 지역을 자리 지역으로 모아 사업장이 많은 차례로 준다', async () => {
    customer = {
      kind: 'customer',
      name: HONG,
      businessAreas: [
        // 부산의 두 구는 자리 하나라 한 사업장으로 한 번만 센다.
        business(
          '1',
          'past-bids',
          areaOf('02031', '부산/해운대구'),
          areaOf('02041', '부산/수영구')
        ),
        business('2', 'past-bids', GIMHAE, CHANGWON),
        business('3', 'past-bids', CHANGWON)
      ]
    };
    const load = await loaded({ workspaceId: '12', areaCodeValueId: null });
    expect(load.customer).toEqual({
      workspaceId: '12',
      name: HONG,
      pastBidAreas: [
        { areaCodeValueId: CHANGWON.codeValueId, businessCount: 2 },
        { areaCodeValueId: BUSAN.codeValueId, businessCount: 1 },
        { areaCodeValueId: GIMHAE.codeValueId, businessCount: 1 }
      ]
    });
  });

  test('도 전체 공고만 넣은 사업장과 운영자가 정한 지역은 투찰한 지역으로 세지 않는다', async () => {
    customer = {
      kind: 'customer',
      name: HONG,
      businessAreas: [
        business('1', 'past-bids', areaOf('15000', '경남/전체')),
        business('2', 'operator', GIMHAE),
        business('3', 'unset')
      ]
    };
    const load = await loaded({ workspaceId: '12', areaCodeValueId: null });
    expect(load.customer?.pastBidAreas).toEqual([]);
  });

  test('주소가 지역을 짚으면 그 이름을 찾는 칸에 적고, 자리가 아닌 지역이면 비워 둔다', async () => {
    const at = (areaCodeValueId: string) => loaded({ workspaceId: '12', areaCodeValueId });
    expect((await at(GIMHAE.codeValueId)).initialQuery).toBe('경남 김해시');
    expect((await at('1')).initialQuery).toBe('');
  });

  test('지역 이름표의 시도가 묶음과 달라도 표의 줄과 같은 이름을 찾는 칸에 적는다', async () => {
    const renamed = { ...GIMHAE, label: '경상남도/김해시' };
    board = {
      kind: 'seats',
      response: seatsResponse({ areaGroups: [{ sido: GYEONGNAM, areas: [renamed] }] })
    };
    const load = await loaded({ workspaceId: null, areaCodeValueId: GIMHAE.codeValueId });
    expect(load.initialQuery).toBe('경남 김해시');
  });

  test('없는 고객이면 없는 화면이고, 볼 권한이 없으면 표 대신 그 말을 하도록 넘긴다', async () => {
    customer = { kind: 'not-found' };
    expect(await loadSeats({ workspaceId: '99', areaCodeValueId: null })).toEqual({
      kind: 'customer-not-found'
    });
    board = { kind: 'forbidden' };
    customer = { kind: 'forbidden' };
    const load = await loaded({ workspaceId: '12', areaCodeValueId: GIMHAE.codeValueId });
    expect(load).toMatchObject({
      initial: { kind: 'forbidden' },
      customer: null,
      initialQuery: ''
    });
  });
});
