import { describe, expect, test } from 'bun:test';
import { operatorCustomerV1Operations } from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import { getOperatorCustomerWith } from './customers';

/** 연락처 조회에만 준 응답을 돌려준다. 고객 요약과 이용권은 이 시험이 보지 않는다. */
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
