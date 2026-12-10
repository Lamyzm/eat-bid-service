import { describe, expect, test } from 'bun:test';

import { requestBudget, retryWait } from './time-policy';

describe('시간 정책 한 곳', () => {
  test('서버 렌더의 보통 조회는 무거운 계산 조회보다 짧다', () => {
    expect(requestBudget.serverRead).toBeLessThan(requestBudget.serverHeavyRead);
  });

  test('브라우저 예산은 바깥 층 12초다', () => {
    expect(Number(requestBudget.browser)).toBe(12_000);
  });

  test('재시도 대기의 상한은 첫 칸보다 길다', () => {
    expect(retryWait.first).toBeLessThan(retryWait.max);
  });
});
