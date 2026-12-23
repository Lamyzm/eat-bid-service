/**
 * @module 책임: 펼친 내용을 칸을 열 때 받는 부품으로 만든다(`lazyFull`). 받지 못하면 그 실패를 칸에 그대로 던지고, `다시 시도`를 누르거나 다시 열면 새로
 * 받는다. 누르기 직전(올림·초점)에 미리 받는 길(`preload`)도 준다. 칸 폴더는 이것을 `LazyTile`에 넘긴다.
 */
'use client';

import { createContext, use, type ComponentType, type ReactPromise } from 'react';

type FullModule<Props> = { readonly default: ComponentType<Props> };

export type LoadFull<Props> = () => Promise<FullModule<Props>>;
export type LazyFull<Props> = ComponentType<Props> & { readonly preload: () => void };

/** 칸을 열거나 `다시 시도`를 누를 때마다 바뀌는 표다. 펼친 자리(`FullPlace`)가 준다. */
export const FullAttempt = createContext<symbol | null>(null);

/**
 * React `use`가 읽는 표를 promise에 적는다(react.dev `use` "How to implement a promise cache"). 표가 없으면 이미 끝난 promise도 처음 한 번은 쉬어, 미리
 * 받아 둔 칸에서 뼈대가 번쩍인다.
 */
function track<T>(promise: Promise<T>): ReactPromise<T> {
  promise.then(
    (value) => void Object.assign(promise, { status: 'fulfilled', value }),
    (reason: unknown) => void Object.assign(promise, { status: 'rejected', reason })
  );
  return Object.assign(promise, { status: 'pending' as const });
}

interface Loading<Props> {
  readonly promise: ReactPromise<FullModule<Props>>;
  /** 어느 시도가 부른 것인가. 미리 받기는 없다. */
  readonly attempt: symbol | null;
}

/**
 * 부르는 쪽은 모듈 맨 위에서 한 번 만든다. `React.lazy`를 쓰지 않는 까닭은 실패한 import를 영원히 기억해 `다시 시도`가 같은 실패를 다시 던지기
 * 때문이다. 그렇다고 실패하자마자 새로 받게 두면 다시 그릴 때마다 새 요청을 만나 실패를 말하지 못하고 끝없이 받는다. 그래서 실패를 시도에 묶는다.
 */
export function lazyFull<Props extends object = object>(load: LoadFull<Props>): LazyFull<Props> {
  let loading: Loading<Props> | null = null;

  const ask = (attempt: symbol | null) => {
    loading = { promise: track(load()), attempt };
    return loading;
  };

  /** 이번 시도의 실패는 그대로 돌려줘 칸이 실패를 말하게 하고, 앞선 시도(미리 받기, 지난번에 연 것)의 실패는 새로 받는다. */
  const claim = (attempt: symbol | null) =>
    loading === null || (loading.promise.status === 'rejected' && loading.attempt !== attempt)
      ? ask(attempt)
      : loading;

  function Full(props: Props) {
    const { default: Content } = use(claim(use(FullAttempt)).promise);
    return <Content {...props} />;
  }

  // 미리 받기는 실패해도 조용히 넘어간다. 칸을 열면 다시 받고, 그때의 실패는 칸이 말한다.
  const preload = () => {
    if (loading === null || loading.promise.status === 'rejected') ask(null);
  };
  return Object.assign(Full, { preload });
}
