import { act, cleanup, renderHook } from '@testing-library/react';
import { afterAll, afterEach, expect, mock, test } from 'bun:test';
import { useSyncExternalStore } from 'react';

const real = { ...(await import('next/navigation.js')) };

// Next는 바뀐 주소를 낮은 순위로 그려서 느린 기기에서는 화면이 읽는 주소가 주소창보다 늦다. 그 늦음을 손으로 만든다.
let read = new URLSearchParams();
const listeners = new Set<() => void>();
const readAddressBar = () => {
  read = new URLSearchParams(location.search);
  for (const listener of listeners) listener();
};

mock.module('next/navigation.js', () => ({
  ...real,
  usePathname: () => '/work',
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () =>
    useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => read
    )
}));

const { NuqsAdapter } = await import('nuqs/adapters/next/app');
const { useNoticeSearch } = await import('./use-notice-search');

afterEach(cleanup);
afterAll(() => {
  mock.module('next/navigation.js', () => real);
});

/** nuqs가 누름을 주소창에 적을 때까지 기다린다. 적는 간격은 50ms다. */
const written = () => act(() => new Promise((resolve) => setTimeout(resolve, 80)));

test('화면이 새 주소를 읽기 전에 조건을 또 켜도 앞에 켠 조건이 꺼지지 않는다', async () => {
  history.replaceState(null, '', '/work');
  readAddressBar();
  const seen: { floor: string | null; fresh: boolean }[] = [];
  const { result } = renderHook(
    () => {
      const state = useNoticeSearch();
      seen.push({ floor: state.search.floor, fresh: state.search.fresh });
      return state;
    },
    { wrapper: NuqsAdapter }
  );

  await act(async () => result.current.change({ floor: '88' }));
  await written();
  expect(location.search).toBe('?floor=88');

  seen.length = 0;
  await act(async () => result.current.change({ fresh: true }));
  await written();
  await act(async () => readAddressBar());

  expect(new URLSearchParams(location.search).get('floor')).toBe('88');
  expect(seen.filter(({ floor }) => floor !== '88')).toEqual([]);
  expect(seen.at(-1)).toEqual({ floor: '88', fresh: true });
});
