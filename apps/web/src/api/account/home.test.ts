import { describe, expect, test } from 'bun:test';

import { HttpProblemError } from '../_transport/http-problem';
import type { ContractRequest } from '../_transport/request-contract';
import {
  getMyHomeWith,
  getMyResultDayWith,
  getMyResultMonthWith,
  getMyValueMethodWinsWith
} from './home';
import { myHomeQueryKeys } from './home-queries';

interface Sent {
  readonly query: Readonly<Record<string, unknown>>;
}

/** 보낸 query를 적고 `answers`를 차례로 돌려준다. 숫자는 그 HTTP 상태의 Problem이다. */
function requestDouble(sent: Sent[], answers: readonly unknown[]): ContractRequest {
  return Object.assign(
    async (input: Sent) => {
      sent.push(input);
      const answer = answers[Math.min(sent.length, answers.length) - 1];
      if (typeof answer === 'number')
        throw new HttpProblemError({
          type: 'about:blank',
          title: 'test',
          status: answer,
          code: 'TEST',
          requestId: 'test-request'
        } as never);
      return answer;
    },
    { isProblem: (error: unknown) => error instanceof HttpProblemError }
  ) as unknown as ContractRequest;
}

describe('홈 조회', () => {
  test('고른 사업장이 없으면 사업장 조건을 보내지 않고, 고르면 모두 보낸다', async () => {
    const sent: Sent[] = [];
    const request = requestDouble(sent, [{}]);
    await getMyHomeWith(request, { businessIds: [] });
    await getMyHomeWith(request, { businessIds: ['9007199254740993', '3'] });
    expect(sent[0]?.query).not.toHaveProperty('businessId');
    expect(sent[1]?.query).toMatchObject({ businessId: ['9007199254740993', '3'] });
  });

  test('넣은 공고가 가장 많은 시도, 담은 결과 수집의 시각, 오늘 마감하는 내 공고를 늘 함께 묻는다', async () => {
    const sent: Sent[] = [];
    await getMyHomeWith(requestDouble(sent, [{}]), { businessIds: [] });
    expect(sent.map(({ query }) => query)).toEqual([
      { include: ['region', 'collected', 'closing-today'] }
    ]);
  });

  test('오늘 마감하는 내 공고를 모르는 옛 서버의 400이면 그것만 빼고 다시 묻는다', async () => {
    const sent: Sent[] = [];
    const read = await getMyHomeWith(requestDouble(sent, [400, { today: '2026-11-23' }]), {
      businessIds: ['3']
    });
    expect(read).toMatchObject({ kind: 'home', response: { today: '2026-11-23' } });
    expect(sent[1]?.query).toEqual({ businessId: ['3'], include: ['region', 'collected'] });
    expect(getMyHomeWith(requestDouble([], [500]), { businessIds: [] })).rejects.toThrow();
  });

  test('남의 사업장(403)은 결과 값으로, 그 밖의 실패는 예외로 돌려준다', async () => {
    expect(await getMyHomeWith(requestDouble([], [403]), { businessIds: ['3'] })).toEqual({
      kind: 'forbidden'
    });
    const failed = getMyHomeWith(requestDouble([], [503]), { businessIds: [] });
    expect(await failed.catch((error: unknown) => error)).toBeInstanceOf(HttpProblemError);
  });

  test('한 달의 날짜별 숫자는 구간도 그 달로 좁혀 묻는다', async () => {
    const sent: Sent[] = [];
    const daysOfMonth = { month: '2026-10', days: [] };
    const read = await getMyResultMonthWith(requestDouble(sent, [{ daysOfMonth }]), {
      businessIds: [],
      month: '2026-10'
    });
    expect(sent[0]?.query).toMatchObject({
      fromMonth: '2026-10',
      throughMonth: '2026-10',
      daysOfMonth: '2026-10'
    });
    expect(read).toEqual({ kind: 'month', response: daysOfMonth });
  });

  test('값 방식 집계는 달을 고르지 않으면 구간 없이 묻고, 고르면 그달의 목록만 묻는다', async () => {
    const sent: Sent[] = [];
    const request = requestDouble(sent, [{}]);
    const input = { businessIds: ['3'], missedMethod: 'selected' as const };
    await getMyValueMethodWinsWith(request, { ...input, month: null });
    await getMyValueMethodWinsWith(request, { ...input, month: '2026-10' });
    expect(sent.map(({ query }) => query)).toEqual([
      { businessId: ['3'], missedMethod: 'selected', include: ['title', 'selected-source'] },
      {
        businessId: ['3'],
        missedMethod: 'selected',
        fromMonth: '2026-10',
        throughMonth: '2026-10',
        include: ['title']
      }
    ]);
  });

  test('달을 고르지 않은 값 방식 집계의 캐시 key는 달을 모르는 key와 같다', () => {
    const scope = { principalId: 'p', workspaceId: 'w' };
    const year = myHomeQueryKeys.methods(scope, ['3'], 'selected');
    expect(myHomeQueryKeys.methods(scope, ['3'], 'selected', null)).toEqual(year);
    expect(year.at(-1)).toBe('selected');
    expect(myHomeQueryKeys.methods(scope, ['3'], 'selected', '2026-10')).toEqual([
      ...year,
      '2026-10'
    ]);
  });

  test('물은 달의 날짜별 숫자가 응답에 없으면 빈 달로 꾸미지 않고 실패로 드러낸다', async () => {
    const read = getMyResultMonthWith(requestDouble([], [{}]), {
      businessIds: [],
      month: '2026-10'
    });
    expect(await read.catch((error: unknown) => error)).toBeInstanceOf(Error);
  });

  test('하루가 한 쪽을 넘으면 끝까지 이어 읽어 줄을 차례대로 모은다', async () => {
    const sent: Sent[] = [];
    const pages = [
      { rows: ['가', '나'], nextCursor: '1795-200' },
      { rows: ['다'], nextCursor: '1795-300' },
      { rows: ['라'], nextCursor: null }
    ];
    const read = await getMyResultDayWith(requestDouble(sent, pages), {
      businessIds: ['3'],
      day: '2026-10-05'
    });
    expect(read).toEqual({ kind: 'day', rows: ['가', '나', '다', '라'] } as never);
    expect(sent.map(({ query }) => query.cursor)).toEqual([undefined, '1795-200', '1795-300']);
    expect(sent.every(({ query }) => query.day === '2026-10-05')).toBe(true);
  });

  test('끝나지 않는 하루는 모자란 목록을 다 읽은 것처럼 돌려주지 않는다', async () => {
    const endless = requestDouble([], [{ rows: ['가'], nextCursor: '1795-400' }]);
    const read = getMyResultDayWith(endless, { businessIds: [], day: '2026-10-05' });
    expect(await read.catch((error: Error) => error.message)).toContain('끝까지 읽지 못했습니다');
  });
});
