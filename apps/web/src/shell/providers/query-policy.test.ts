import { describe, expect, test } from 'bun:test';
import { MutationObserver, dehydrate } from '@tanstack/react-query';

import { shouldRetryRead } from '@/shared/lib/request-failure';

import {
  createQueryClient,
  createQueryClientResolver,
  type QueryClientPorts
} from './query-client';
import { shouldMountQueryDevtools } from './query-provider';

function recordingPorts() {
  const reports: unknown[] = [];
  const ports: QueryClientPorts = { report: (error) => reports.push(error) };
  return { reports, ports };
}

function failure(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { name: 'HttpProblemError', status });
}

async function rejectQuery(
  client: ReturnType<typeof createQueryClient>,
  key: string,
  error: unknown,
  cached = false
) {
  if (cached) client.setQueryData([key], '이미 보이는 값');
  await client
    .fetchQuery({
      queryKey: [key],
      queryFn: async () => {
        throw error;
      },
      retry: false,
      staleTime: 0
    })
    .catch(() => undefined);
}

describe('전역 Query와 Mutation 정책', () => {
  test('첫 읽기와 배경 다시 읽기의 실패를 모두 보고한다', async () => {
    const { reports, ports } = recordingPorts();
    const client = createQueryClient(ports);
    const first = failure(503);
    const background = Object.assign(new Error('fetch failed'), { name: 'NetworkError' });

    await rejectQuery(client, 'first-read', first);
    await rejectQuery(client, 'background-read', background, true);

    expect(reports).toEqual([first, background]);
  });

  test('취소와 세션 없음은 보고하지 않는다', async () => {
    const { reports, ports } = recordingPorts();
    const client = createQueryClient(ports);

    await rejectQuery(client, 'aborted', new DOMException('요청 취소', 'AbortError'), true);
    await rejectQuery(client, 'signed-out', failure(401), true);

    expect(reports).toEqual([]);
  });

  test('쓰기 실패는 보고만 하고 알림은 누른 자리에 맡긴다', async () => {
    const { reports, ports } = recordingPorts();
    const client = createQueryClient(ports);
    const error = failure(500);
    const mutation = new MutationObserver(client, {
      mutationKey: ['save'],
      mutationFn: async () => {
        throw error;
      }
    });

    await mutation.mutate().catch(() => undefined);

    expect(reports).toEqual([error]);
  });

  test('쿼리 재시도는 한 층 정책을 기본값으로 쓰고 쓰기는 다시 보내지 않는다', () => {
    const defaults = createQueryClient(recordingPorts().ports).getDefaultOptions();

    expect(defaults.queries?.retry).toBe(shouldRetryRead);
    expect(defaults.mutations?.retry).toBe(false);
  });

  test('기본 stale time과 pending dehydration 정책을 보존한다', async () => {
    const client = createQueryClient(recordingPorts().ports);
    let resolveQuery: ((value: string) => void) | undefined;
    const pending = client.fetchQuery({
      queryKey: ['pending-query'],
      queryFn: () =>
        new Promise<string>((resolve) => {
          resolveQuery = resolve;
        })
    });

    expect(client.getDefaultOptions().queries?.staleTime).toBe(60_000);
    expect(dehydrate(client).queries.map((query) => query.queryKey)).toContainEqual([
      'pending-query'
    ]);
    resolveQuery?.('완료');
    await pending;
  });

  test('server resolver는 매번 새 client를 만들고 browser resolver는 하나를 재사용한다', () => {
    const ports = recordingPorts().ports;
    const getServerClient = createQueryClientResolver({ isServer: true, ports });
    const getBrowserClient = createQueryClientResolver({ isServer: false, ports });

    expect(getServerClient()).not.toBe(getServerClient());
    expect(getBrowserClient()).toBe(getBrowserClient());
  });

  test('React Query Devtools는 development에서만 활성화한다', () => {
    expect(shouldMountQueryDevtools('development')).toBe(true);
    expect(shouldMountQueryDevtools('production')).toBe(false);
    expect(shouldMountQueryDevtools('test')).toBe(false);
  });

  test('Request meta에는 아무 값도 실을 수 없다', () => {
    const client = createQueryClient(recordingPorts().ports);
    const assertMetaContract = () => {
      client.setQueryDefaults(['valid-meta'], { meta: {} });
      client.setQueryDefaults(['invalid-meta'], {
        // @ts-expect-error 업무 값과 표시 갈래는 Query meta 계약에 들어갈 수 없다.
        meta: { bidValue: '99.9' }
      });
    };

    expect(typeof assertMetaContract).toBe('function');
  });
});
