import { describe, expect, test } from 'bun:test';

import { stripHeight, UNREAD_STRIP, type StripFacts } from './strip-height';

const height = (facts: Partial<StripFacts>) =>
  Number.parseFloat(
    stripHeight({
      stage: 'before',
      count: 1,
      hasValues: false,
      hasRebid: false,
      hasReceived: false,
      ...facts
    })
  );

describe('휴대폰의 파란 칸 높이', () => {
  test('사업장이 늘면 칸의 줄만큼 높아지고, 열 곳을 넘으면 더 높아지지 않는다', () => {
    expect(height({ count: 3 })).toBeLessThan(height({ count: 5 }));
    expect(height({ count: 8 })).toBeLessThan(height({ count: 10 }));
    expect(height({ count: 14 })).toBe(height({ count: 10 }));
  });

  test('개찰 전 한 곳은 사업장 칸 대신 단계가 서고, 명단이 나오면 한 곳도 칸이 선다', () => {
    expect(height({ count: 1 })).toBeLessThan(height({ count: 2 }));
    expect(height({ stage: 'opened', count: 1 })).toBeGreaterThan(
      height({ stage: 'opened', count: 0 })
    );
  });

  test('유찰된 공고의 한 곳은 넣은 값이나 받은 추천이 있으면 칸이 서고, 없으면 단계가 선다', () => {
    const failed = { stage: 'failed', count: 1 } as const;
    expect(height({ ...failed, hasValues: true })).toBeGreaterThan(height(failed));
  });

  test('재공고가 없는 유찰 공고는 값 자리를 비워 두지 않는다', () => {
    const failed = { stage: 'failed', count: 3, hasValues: true } as const;
    expect(height({ ...failed, hasRebid: true })).toBeGreaterThan(
      height({ ...failed, hasRebid: false })
    );
  });

  test('명단이 나온 공고에서 받은 추천이 있으면 첫 자리의 셋째 줄만큼 높다', () => {
    const opened = { stage: 'opened', count: 3 } as const;
    expect(height({ ...opened, hasReceived: true })).toBeGreaterThan(height(opened));
    expect(height({ hasReceived: true })).toBe(height({}));
  });

  test('사업장 수를 모르는 동안에는 열 곳의 높이로 자리를 잡는다', () => {
    expect(Number.parseFloat(UNREAD_STRIP)).toBe(height({ count: 10 }));
  });
});
