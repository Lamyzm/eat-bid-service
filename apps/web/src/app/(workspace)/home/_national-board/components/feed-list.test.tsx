import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, test } from 'bun:test';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { renderToStaticMarkup } from 'react-dom/server';

import { HomeProvider } from '@/app/(workspace)/home/_components/home-provider';
import { groupWire } from '@/app/(workspace)/home/__fixtures__/national';

import { FeedList } from './feed-list';

/** effect가 돌기 전의 첫 그림이다. 목록은 여기서 앞의 몇 묶음만 붙이고, 나머지는 뒤에 이어 붙인다. */
function firstDrawing(groupCount: number, search = '') {
  const groups = Array.from({ length: groupCount }, (_unused, index) =>
    groupWire(
      index % 2 === 0 ? 'notices' : 'results',
      new Date(Date.UTC(2026, 10, 23, 1, 40 - index)).toISOString(),
      40
    )
  );
  const html = renderToStaticMarkup(
    <NuqsTestingAdapter searchParams={search}>
      <QueryClientProvider client={new QueryClient()}>
        <HomeProvider value={{ scope: { principalId: '1', workspaceId: '1' }, firmPages: true }}>
          <FeedList
            read={{
              kind: 'ready',
              refreshing: false,
              value: {
                asked: { kind: null, sido: null, sigungus: [] },
                groups,
                listedDay: '2026-11-23',
                today: '2026-11-23'
              }
            }}
            earlier={{ state: 'idle', load: () => undefined }}
            built={null}
          />
        </HomeProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  return {
    drawn: html.match(/data-slot="feed-group"/g)?.length ?? 0,
    isBusy: html.includes('aria-busy="true"'),
    hasEnd: html.includes('이전 소식 더 보기'),
    links: [...html.matchAll(/href="(\/auctions\/[^"]+)"/g)].map(([, href]) => href)
  };
}

describe('목록의 첫 그림', () => {
  test('긴 목록은 앞의 몇 묶음만 붙이고, 다 붙이기 전에는 이어 받는 끝을 두지 않는다', () => {
    expect(firstDrawing(25)).toMatchObject({ drawn: 3, isBusy: true, hasEnd: false });
  });

  test('한 번에 다 붙는 짧은 목록은 이어 받는 끝까지 보인다', () => {
    expect(firstDrawing(2)).toMatchObject({ drawn: 2, isBusy: false, hasEnd: true });
  });
});

describe('소식의 공고 링크', () => {
  test('고른 사업장이 있으면 새 공고와 결과의 모든 줄이 그 사업장으로 상세를 연다', () => {
    const { links } = firstDrawing(2, '?biz=302');
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((href) => !href?.endsWith('?biz=302'))).toEqual([]);
  });

  test('고른 사업장이 없으면 주소에 사업장을 싣지 않는다', () => {
    const { links } = firstDrawing(2);
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((href) => href?.includes('?'))).toEqual([]);
  });
});
