/**
 * @module 책임: browser별 TanStack Query client 생성과 공통 server-state 정책(재시도 한 층·실패 보고)을 소유한다.
 * 쿼리마다 `retry`를 손으로 적지 않게 기본값을 여기 한 곳에 둔다(가이드 0-(c), 보고서 F2·F6).
 */
import {
  MutationCache,
  QueryCache,
  QueryClient,
  defaultShouldDehydrateQuery,
  isServer
} from '@tanstack/react-query';

import {
  classifyRequestFailure,
  retryDelayMilliseconds,
  shouldRetryRead
} from '@/shared/lib/request-failure';
import { queryFreshness } from '@/shared/lib/time-policy';

/**
 * Query·Mutation meta에는 아무것도 싣지 않는다. 2026-12-10까지 있던 켜는 표시(`errorPresentation: 'toast'`)는 켠 쿼리가 0곳인
 * 죽은 코드였고, 끄는 표시로 뒤집어 보니 브라우저 쿼리 훅 거의 전부가 이미 실패를 제자리에서 말해 같은 실패가 두 번 보였다(#570
 * 사용 흐름 리뷰). 그래서 읽기 실패에는 전역 토스트가 없고 표시할 갈래도 없다. 업무 값과 서버 응답은 싣지 않는다.
 */
export type RequestMeta = Readonly<Record<string, never>>;

export interface QueryClientPorts {
  readonly report: (error: unknown) => void;
}

export interface QueryClientResolverOptions {
  readonly isServer: boolean;
  readonly ports: QueryClientPorts;
}

/**
 * 실패는 보고만 하고 화면에 알리지 않는다.
 * - 읽기 실패: 화면의 상태 칸(`ReadFailure`·hook의 `{ kind: 'failed' }`)이 말한다.
 * - 쓰기 실패: 누른 자리(`mutate`의 `onError`·폼 바닥 줄)가 말한다.
 * 여기서 토스트를 띄우면 같은 실패가 두 번 보이고, 이미 떠난 화면의 실패가 다른 화면 위에 뜬다(가이드 0-(c) "하지 말 것").
 * 취소는 우리가 끊은 것이고 세션 없음은 로그인 게이트가 화면으로 말하므로 보고도 하지 않는다.
 */
function reportUnlessQuiet(error: unknown, ports: QueryClientPorts): void {
  const kind = classifyRequestFailure(error);
  if (kind === 'aborted' || kind === 'unauthenticated') return;
  ports.report(error);
}

export function createQueryClient(ports: QueryClientPorts): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => reportUnlessQuiet(error, ports)
    }),
    mutationCache: new MutationCache({
      onError: (error) => reportUnlessQuiet(error, ports)
    }),
    defaultOptions: {
      queries: {
        staleTime: queryFreshness.standard,
        retry: shouldRetryRead,
        retryDelay: retryDelayMilliseconds
      },
      // 쓰기는 다시 보내면 두 번 실행될 수 있다. 다시 누르는 것은 사람이 정한다.
      mutations: { retry: false },
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === 'pending'
      }
    }
  });
}

export function createQueryClientResolver(options: QueryClientResolverOptions): () => QueryClient {
  let browserQueryClient: QueryClient | undefined;
  return () => {
    // 서버 요청끼리 cache가 섞이지 않게 매번 만들고, 브라우저에서는 화면 전환에도 같은 cache를 유지한다.
    if (options.isServer) return createQueryClient(options.ports);
    browserQueryClient ??= createQueryClient(options.ports);
    return browserQueryClient;
  };
}

const applicationPorts: QueryClientPorts = {
  report: (error) => {
    // 정상 경로의 초기 bundle에는 관측 SDK를 싣지 않고 실제 오류가 생겼을 때만 불러온다. SDK를 못 불러오면 보고할 길이
    // 없으므로 그 실패는 화면에 영향이 없게 버린다.
    void import('@sentry/nextjs')
      .then(({ captureException }) => captureException(error))
      .catch(() => undefined);
  }
};

const resolveQueryClient = createQueryClientResolver({ isServer, ports: applicationPorts });

export function getQueryClient(): QueryClient {
  return resolveQueryClient();
}
