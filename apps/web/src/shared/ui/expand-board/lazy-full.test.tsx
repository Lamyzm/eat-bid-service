import { describe, expect, mock, test } from 'bun:test';
import { act, fireEvent, render, within } from '@testing-library/react';

/** 실패 안내의 `다시 시도`가 Next 라우터를 읽는다. `mock.module`은 되돌려지지 않아 다른 시험(section-boundary)과 같은 꼴의 대역을 쓴다. */
const real = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => window.location.pathname
}));

const { FullPlace } = await import('./full-place');
const { lazyFull } = await import('./lazy-full');

const Content = ({ name }: { readonly name: string }) => <p>{name}의 펼친 내용</p>;
const screen = () => within(document.body);
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

/** 부를 때마다 정해 둔 차례로 늦게 끝나는 받기다. 끊긴 회선처럼 실패도 한 박자 뒤에 온다. */
function slowLoads(...outcomes: readonly ('온다' | '끊긴다')[]) {
  let count = 0;
  const Full = lazyFull(async () => {
    const outcome = outcomes[Math.min(count, outcomes.length - 1)];
    count += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (outcome === '끊긴다') throw new Error('끊김');
    return { default: Content };
  });
  return { Full, count: () => count };
}

const show = (Full: ReturnType<typeof slowLoads>['Full']) =>
  act(async () =>
    render(
      <FullPlace id='full' subject='내용'>
        <Full name='결과' />
      </FullPlace>
    )
  );

/** React가 잡은 오류를 콘솔에도 적는다. 시험이 일부러 낸 오류라 그동안만 막는다. */
async function quietly(run: () => Promise<void>): Promise<void> {
  const original = console.error;
  console.error = () => undefined;
  try {
    await run();
  } finally {
    console.error = original;
  }
}

describe('칸을 열 때 받는 펼친 내용', () => {
  test('만들기만 해서는 받지 않고, 열 때 한 번 받아 props를 그대로 넘긴다', async () => {
    const { Full, count } = slowLoads('온다');
    expect(count()).toBe(0);
    await show(Full);
    await wait(40);
    expect(screen().getByText('결과의 펼친 내용')).toBeTruthy();
    expect(count()).toBe(1);
  });

  test('미리 받아 두었으면 뼈대 없이 첫 그림부터 내용이 선다', async () => {
    const { Full } = slowLoads('온다');
    Full.preload();
    await wait(40);
    // `act` 없이 그려, 기다림 없이 나온 첫 그림을 본다.
    render(
      <FullPlace id='full' subject='내용'>
        <Full name='결과' />
      </FullPlace>
    );
    expect(screen().getByText('결과의 펼친 내용')).toBeTruthy();
    expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  test('뼈대가 떠오른 뒤에 온 내용만 기다린 표지를 달고, 뼈대 조각의 깜빡임은 세지 않는다', async () => {
    const arrival = Promise.withResolvers<{ readonly default: typeof Content }>();
    await show(lazyFull(() => arrival.promise));
    const starts = (animationName: string) =>
      act(async () => {
        const skeleton = document.querySelector('[data-slot="full-skeleton"] > *');
        if (skeleton) fireEvent.animationStart(skeleton, { animationName });
      });
    await starts('pulse');
    expect(document.querySelector('[data-waited]')).toBeNull();
    await starts('tile-appear');
    await act(async () => arrival.resolve({ default: Content }));
    expect(screen().getByText('결과의 펼친 내용').closest('[data-waited]')).not.toBeNull();
  });

  test('미리 받기는 실패해도 조용하고, 열 때 새로 받아 보인다', async () => {
    const { Full, count } = slowLoads('끊긴다', '온다');
    Full.preload();
    await wait(40);
    await show(Full);
    await wait(40);
    expect(screen().getByText('결과의 펼친 내용')).toBeTruthy();
    expect(count()).toBe(2);
  });

  test('늦게 실패해도 되풀이해 받지 않고 실패를 말하며, 다시 시도를 누르면 한 번 더 받는다', async () => {
    const { Full, count } = slowLoads('끊긴다', '온다');
    await quietly(async () => {
      await show(Full);
      await wait(120);
    });
    expect(screen().getByRole('alert').textContent).toContain('내용을 불러오지 못했어요');
    expect(count()).toBe(1);
    await act(
      async () => void fireEvent.click(screen().getByRole('button', { name: '다시 시도' }))
    );
    await wait(40);
    expect(screen().getByText('결과의 펼친 내용')).toBeTruthy();
    expect(count()).toBe(2);
  });

  test('실패한 칸을 닫았다 다시 열면 새로 받는다', async () => {
    const { Full, count } = slowLoads('끊긴다', '온다');
    await quietly(async () => {
      await show(Full);
      await wait(40);
    });
    document.body.replaceChildren();
    await show(Full);
    await wait(40);
    expect(screen().getByText('결과의 펼친 내용')).toBeTruthy();
    expect(count()).toBe(2);
  });
});
