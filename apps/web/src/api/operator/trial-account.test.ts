import { describe, expect, test } from 'bun:test';
import { operatorTrialAccountV1Operations } from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import { addOperatorTrialBusinessWith, getOperatorTrialAccountWith } from './trial-account';

function answering(answer: () => unknown) {
  const inputs: unknown[] = [];
  const request = Object.assign(
    async (input: unknown) => {
      inputs.push(input);
      return answer();
    },
    { isProblem: (error: unknown) => !(error instanceof Error) }
  ) as unknown as ContractRequest;
  return { request, inputs };
}

describe('체험 계정 찾기', () => {
  test('서버가 준 번호를 그대로 넘기고, 만들지 않았으면 null이다', async () => {
    for (const workspaceId of ['99', null]) {
      const { request } = answering(() => ({ workspaceId }));
      expect(await getOperatorTrialAccountWith(request, {})).toBe(workspaceId);
    }
  });

  test('서버가 답하지 못하면 고객 화면을 막지 않고 체험 계정이 없는 것과 같게 본다', async () => {
    for (const status of [404, 403, 503]) {
      const { request } = answering(() => {
        throw { status };
      });
      expect(await getOperatorTrialAccountWith(request, {})).toBeNull();
    }
  });

  test('연결이 끊긴 것은 숨기지 않는다', async () => {
    const { request } = answering(() => {
      throw new Error('끊김');
    });
    let failed: unknown;
    await getOperatorTrialAccountWith(request, {}).catch((error: unknown) => (failed = error));
    expect(failed).toEqual(new Error('끊김'));
  });
});

test('번호는 그 계정의 경로로 보내고 서버의 답을 그대로 넘긴다', async () => {
  const { request, inputs } = answering(() => ({ kind: 'already-added' }));
  expect(
    await addOperatorTrialBusinessWith(request, { workspaceId: '99', businessNumber: '9000010023' })
  ).toEqual({ kind: 'already-added' });
  expect(inputs).toEqual([
    {
      operation: operatorTrialAccountV1Operations.addOperatorTrialBusiness,
      path: { workspaceId: '99' },
      body: { businessNumber: '9000010023' }
    }
  ]);
});
