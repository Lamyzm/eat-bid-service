import { describe, expect, test } from 'bun:test';
import {
  operatorBusinessSlotsV1Operations,
  operatorCustomerV1Operations
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorBusinessSlotsWith, setOperatorBusinessSlotsWith } from './business-slots';
import { getOperatorCustomerWith, listOperatorCustomersWith } from './customers';

/** 연락처 조회에만 준 응답을 돌려준다. 고객 요약과 이용권, 칸 수는 이 시험이 보지 않는다. */
function requestDouble(inputs: unknown[], contact: unknown): ContractRequest {
  return Object.assign(
    async (input: { readonly operation: unknown }) => {
      inputs.push(input);
      return input.operation === operatorCustomerV1Operations.getOperatorCustomerContactPhone
        ? contact
        : {};
    },
    { isProblem: () => false }
  ) as unknown as ContractRequest;
}

async function readContact(contact: unknown) {
  const inputs: unknown[] = [];
  const read = await getOperatorCustomerWith(requestDouble(inputs, contact), { workspaceId: '12' });
  return { inputs, contact: read.kind === 'customer' ? read.contact : read.kind };
}

describe('운영자 고객 한 명의 연락처', () => {
  test('이름을 물어보고, 받은 이름과 번호를 함께 넘긴다', async () => {
    const { inputs, contact } = await readContact({
      phoneNumber: '010-0000-0000',
      contactName: '홍길동'
    });
    expect(contact).toEqual({ phoneNumber: '010-0000-0000', name: '홍길동' });
    expect(inputs).toContainEqual(
      expect.objectContaining({
        operation: operatorCustomerV1Operations.getOperatorCustomerContactPhone,
        query: { include: 'contact-name' }
      })
    );
  });

  test('배포가 겹치는 동안 옛 서버가 이름을 싣지 않으면 이름 없는 고객과 같게 넘긴다', async () => {
    const { contact } = await readContact({ phoneNumber: '010-0000-0000' });
    expect(contact).toEqual({ phoneNumber: '010-0000-0000', name: null });
  });
});

/** 어떤 operation을 불러도 같은 답을 돌려주고 받은 요청을 남긴다. */
function recorder(answer: unknown) {
  const inputs: { readonly operation: unknown; readonly [key: string]: unknown }[] = [];
  const request = Object.assign(
    async (input: { readonly operation: unknown }) => {
      inputs.push(input);
      return answer;
    },
    { isProblem: () => false }
  ) as unknown as ContractRequest;
  return { inputs, request };
}

describe('운영자 고객의 사업장 칸 수', () => {
  test('목록은 칸 수와 칸에 든 사업장을 늘 함께 물어본다', async () => {
    const { inputs, request } = recorder({});
    await listOperatorCustomersWith(request, { state: 'over' });
    expect(inputs).toEqual([
      expect.objectContaining({
        operation: operatorCustomerV1Operations.listOperatorCustomers,
        query: expect.objectContaining({ state: 'over', include: 'business-slots' })
      })
    ]);
  });

  test('고객 한 명은 요약과 나란히 읽은 칸 수를 함께 넘긴다', async () => {
    const slots = { workspaceId: '12', slots: 3 };
    const { inputs, request } = recorder(slots);
    const read = await getOperatorCustomerWith(request, { workspaceId: '12' });
    expect(read.kind === 'customer' ? read.slots : null).toEqual(slots as never);
    expect(inputs.map((input) => input.operation)).toContain(
      operatorBusinessSlotsV1Operations.getOperatorBusinessSlots
    );
  });

  test('고객 한 명은 같은 번호를 등록한 고객의 이름까지 물어본다', async () => {
    const { inputs, request } = recorder({});
    await getOperatorCustomerWith(request, { workspaceId: '12' });
    expect(inputs).toContainEqual(
      expect.objectContaining({
        operation: operatorCustomerV1Operations.getOperatorCustomer,
        query: { include: 'same-number-customers' }
      })
    );
  });

  test('바꾸기는 그 고객의 칸 수만 보내고, 1보다 작은 수는 보내기 전에 막는다', async () => {
    const { inputs, request } = recorder({});
    await getOperatorBusinessSlotsWith(request, { workspaceId: '12' });
    await setOperatorBusinessSlotsWith(request, { workspaceId: '12', slots: 6 });
    expect(inputs[1]).toEqual(
      expect.objectContaining({ path: { workspaceId: '12' }, body: { slots: 6 } })
    );
    await expect(
      setOperatorBusinessSlotsWith(request, { workspaceId: '12', slots: 0 })
    ).rejects.toThrow();
    expect(inputs.length).toBe(2);
  });
});
