import { describe, expect, test } from 'bun:test';

import { classifyRequestFailure, retryDelayMilliseconds, shouldRetryRead } from './request-failure';

function named(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

function withStatus(status: number, name = 'HttpProblemError'): Error & { status: number } {
  return Object.assign(named(name), { status });
}

describe('요청 실패 갈래', () => {
  test('취소·시간 초과·연결 끊김을 이름으로 가른다', () => {
    expect(classifyRequestFailure(new DOMException('취소', 'AbortError'))).toBe('aborted');
    expect(classifyRequestFailure(named('TimeoutError'))).toBe('timeout');
    // ky는 응답 없는 실패를 NetworkError로 감싸고 원래 TypeError를 cause에 둔다.
    const network = Object.assign(named('NetworkError'), { cause: new TypeError('fetch failed') });
    expect(classifyRequestFailure(network)).toBe('offline');
  });

  test('감싸지 않은 TypeError는 우리 코드 결함이라 끊김이 아니라 모름이다', () => {
    expect(classifyRequestFailure(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(
      'unknown'
    );
  });

  test('status로 세션 없음·잠시 뒤·상류 장애·거절을 가른다', () => {
    expect(classifyRequestFailure(withStatus(401))).toBe('unauthenticated');
    expect(classifyRequestFailure(withStatus(429))).toBe('throttled');
    expect(classifyRequestFailure(withStatus(408))).toBe('unavailable');
    expect(classifyRequestFailure(withStatus(503, 'HttpStatusError'))).toBe('unavailable');
    expect(classifyRequestFailure(withStatus(404))).toBe('rejected');
  });

  test('계약 불일치는 2xx status를 실어 와도 우리 쪽 거절로 본다', () => {
    expect(classifyRequestFailure(withStatus(200, 'ContractResponseError'))).toBe('rejected');
  });

  test('resource가 감싼 업무 오류는 cause를 따라 원래 실패로 가른다', () => {
    const wrapped = new Error('로그인이 필요해요.', { cause: withStatus(401) });
    expect(classifyRequestFailure(wrapped)).toBe('unauthenticated');
  });

  test('status도 이름도 없는 오류는 모름으로 남긴다', () => {
    expect(classifyRequestFailure(new RangeError('계약 밖 값'))).toBe('unknown');
    expect(classifyRequestFailure('문자열 거절')).toBe('unknown');
  });
});

describe('조회 재시도 정책', () => {
  test('상류 장애·잠시 뒤·연결 끊김은 두 번까지 다시 읽는다', () => {
    for (const error of [withStatus(503), withStatus(429), named('NetworkError')]) {
      expect(shouldRetryRead(0, error)).toBe(true);
      expect(shouldRetryRead(1, error)).toBe(true);
      expect(shouldRetryRead(2, error)).toBe(false);
    }
  });

  test('시간 초과는 DB가 아직 첫 질의를 돌리고 있을 수 있어 다시 읽지 않는다', () => {
    expect(shouldRetryRead(0, named('TimeoutError'))).toBe(false);
  });

  test('취소·세션 없음·거절·모름은 다시 읽지 않는다', () => {
    for (const error of [
      new DOMException('취소', 'AbortError'),
      withStatus(401),
      withStatus(404),
      new RangeError('계약 밖 값'),
      new TypeError('우리 결함')
    ]) {
      expect(shouldRetryRead(0, error)).toBe(false);
    }
  });

  test('대기는 1초에서 두 배씩 늘고 30초를 넘지 않는다', () => {
    expect(retryDelayMilliseconds(0)).toBe(1_000);
    expect(retryDelayMilliseconds(1)).toBe(2_000);
    expect(retryDelayMilliseconds(10)).toBe(30_000);
  });
});
