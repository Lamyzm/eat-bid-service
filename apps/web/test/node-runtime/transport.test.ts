// bun 시험은 happy-dom이 `location`을 심고 bun의 Response가 오류 본문을 다르게 소비해, Node에서만 깨지는 전송 경계를 초록으로
// 보여 준 적이 있다(2026-09-10 EAT-141). 이 파일은 운영 runtime인 Node의 fetch로 실제 HTTP 서버를 불러 같은 경계를 다시 본다.
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { auctionV1Operations } from '@eatbid/contracts/api/v1/auctions';
import { HttpProblemError, HttpStatusError } from '../../src/api/_transport/http-problem';
import { createContractRequest } from '../../src/api/_transport/request-contract';
import type { TransportResilience } from '../../src/api/_transport/request-resilience';

const auctionId = '9007199254740993';
// bun 시험(request-contract.test.ts)과 같은 Problem 표본이다. 계약이 strict라 필드를 더하면 Problem으로 읽히지 않는다.
const problem = {
  type: 'https://eatbid.dev/problems/auction-not-found',
  title: '공고를 찾을 수 없음',
  status: 404,
  code: 'AUCTION_NOT_FOUND',
  requestId: 'request-404'
};

type Scenario = 'problem' | 'unavailable-then-problem' | 'unavailable';
let scenario: Scenario = 'problem';
let attempts = 0;
let origin = '';

function sendProblem(response: ServerResponse) {
  response.writeHead(404, { 'content-type': 'application/problem+json' });
  response.end(JSON.stringify(problem));
}

function sendUnavailable(response: ServerResponse) {
  response.writeHead(503, { 'content-type': 'text/plain', 'x-request-id': 'request-503' });
  response.end('잠시 뒤');
}

const server = createServer((_request, response) => {
  attempts += 1;
  if (scenario === 'problem') return sendProblem(response);
  if (scenario === 'unavailable-then-problem' && attempts > 1) return sendProblem(response);
  return sendUnavailable(response);
});

// 시험이 1초 안에 끝나게 재시도 한 번과 짧은 예산만 둔다. 단위 브랜드는 transport가 만드는 값과 같은 밀리초다.
const quickRetry = { timeout: 2_000, retryLimit: 1 } as unknown as TransportResilience;

function startScenario(next: Scenario) {
  scenario = next;
  attempts = 0;
}

function nodeRequest() {
  return createContractRequest({
    fetch: (input, init) => fetch(input, init),
    resolveOrigin: () => origin,
    resilience: quickRetry
  });
}

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Node runtime의 계약 전송 경계', () => {
  test('Node fetch가 받은 Problem Details 404를 본문째 읽어 HttpProblemError로 돌려준다', async () => {
    startScenario('problem');
    await assert.rejects(
      nodeRequest()({ operation: auctionV1Operations.find, path: { auctionId } }),
      (error: unknown) =>
        error instanceof HttpProblemError &&
        error.code === 'AUCTION_NOT_FOUND' &&
        error.requestId === 'request-404'
    );
    assert.equal(attempts, 1);
  });

  test('재시도 대상 503 뒤에 온 404도 본문이 소비되지 않은 채 Problem Details로 판정된다', async () => {
    startScenario('unavailable-then-problem');
    await assert.rejects(
      nodeRequest()({ operation: auctionV1Operations.find, path: { auctionId } }),
      (error: unknown) => error instanceof HttpProblemError && error.code === 'AUCTION_NOT_FOUND'
    );
    assert.equal(attempts, 2);
  });

  test('재시도를 다 쓴 503은 request id를 보존한 HttpStatusError가 된다', async () => {
    startScenario('unavailable');
    await assert.rejects(
      nodeRequest()({ operation: auctionV1Operations.find, path: { auctionId } }),
      (error: unknown) =>
        error instanceof HttpStatusError &&
        error.status === 503 &&
        error.requestId === 'request-503'
    );
    assert.equal(attempts, 2);
  });

  test('origin 없이 상대 경로만 받으면 Node에는 location이 없어 요청을 만들지 못한다', async () => {
    startScenario('problem');
    assert.equal('location' in globalThis, false);
    const relative = createContractRequest({ fetch: (input, init) => fetch(input, init) });
    await assert.rejects(
      relative({ operation: auctionV1Operations.find, path: { auctionId } }),
      TypeError
    );
    assert.equal(attempts, 0);
  });
});
