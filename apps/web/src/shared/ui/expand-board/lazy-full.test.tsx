import { describe, expect, test } from 'bun:test';
import { act, render, within } from '@testing-library/react';
import { Suspense, type ReactNode } from 'react';

import { lazyFull } from './lazy-full';

const Content = ({ name }: { readonly name: string }) => <p>{name}의 펼친 내용</p>;
const place = (children: ReactNode) => <Suspense fallback='불러오는 중'>{children}</Suspense>;

describe('칸을 열 때 받는 펼친 내용', () => {
  test('만들기만 해서는 받지 않고, 그릴 때 한 번 받아 props를 그대로 넘긴다', async () => {
    let loads = 0;
    const Full = lazyFull(async () => {
      loads += 1;
      return { default: Content };
    });
    expect(loads).toBe(0);
    await act(async () => render(place(<Full name='결과' />)));
    expect(within(document.body).getByText('결과의 펼친 내용')).toBeTruthy();
    expect(loads).toBe(1);
  });

  test('미리 받기는 실패해도 조용하고, 열 때 새로 받아 보인다', async () => {
    let loads = 0;
    const Full = lazyFull(async () => {
      loads += 1;
      if (loads === 1) throw new Error('끊김');
      return { default: Content };
    });
    Full.preload();
    await act(async () => render(place(<Full name='결과' />)));
    expect(within(document.body).getByText('결과의 펼친 내용')).toBeTruthy();
  });
});
