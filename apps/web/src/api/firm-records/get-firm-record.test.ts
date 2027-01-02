import { describe, expect, it } from 'bun:test';
import { firmRecordV1Operations } from '@eatbid/contracts/api/v1/firm-records';

import type { ContractRequest } from '../_transport/request-contract';
import { getFirmRecordWith } from './get-firm-record';

const TOKEN = 'a'.repeat(26);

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

describe('투찰 기록 읽기', () => {
  it('링크의 값을 그대로 묻고 서버의 답을 넘긴다', async () => {
    const { request, inputs } = answering(() => 'record');
    expect(await getFirmRecordWith(request, TOKEN)).toEqual({
      kind: 'opened',
      response: 'record'
    } as never);
    expect(inputs).toEqual([
      { operation: firmRecordV1Operations.getFirmRecord, path: { token: TOKEN } }
    ]);
  });

  it('값의 꼴이 아니면 서버에 묻지 않고 끝난 링크로 본다', async () => {
    const { request, inputs } = answering(() => 'record');
    for (const token of ['', 'abc', `${TOKEN}4`, TOKEN.toUpperCase(), '..%2Foperator']) {
      expect(await getFirmRecordWith(request, token)).toEqual({ kind: 'closed' });
    }
    expect(inputs).toEqual([]);
  });

  it('없거나 끄거나 기한이 지난 링크는 값으로 돌리고 그 밖의 실패는 던진다', async () => {
    const closed = answering(() => {
      throw { status: 404 };
    });
    expect(await getFirmRecordWith(closed.request, TOKEN)).toEqual({ kind: 'closed' });
    const broken = answering(() => {
      throw { status: 503 };
    });
    let failed: unknown;
    await getFirmRecordWith(broken.request, TOKEN).catch((error: unknown) => (failed = error));
    expect(failed).toEqual({ status: 503 });
  });
});
