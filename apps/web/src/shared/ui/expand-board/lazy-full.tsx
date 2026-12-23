/**
 * @module 책임: 펼친 내용을 칸을 열 때 받는 부품으로 만든다(`lazyFull`). 받기에 실패한 뒤 `다시 시도`를 누르면 새로 받게 하고, 누르기 직전(올림·초점)에
 * 미리 받는 길(`preload`)을 함께 준다.
 */
'use client';

import { lazy, type ComponentType } from 'react';

type FullModule<Props> = { readonly default: ComponentType<Props> };

export type LazyFull<Props> = ComponentType<Props> & { readonly preload: () => void };

/**
 * 부르는 쪽은 모듈 맨 위에서 한 번 만든다. `React.lazy`는 실패한 import를 영원히 기억해 경계를 풀어도 같은 실패를 다시 던진다. 그래서 실패하면 다음
 * 그림이 쓸 것을 새로 만들어 둔다.
 */
export function lazyFull<Props extends object = object>(
  load: () => Promise<FullModule<Props>>
): LazyFull<Props> {
  const request = () =>
    lazy(() =>
      load().catch((error: unknown) => {
        Current = request();
        throw error;
      })
    );
  let Current = request();
  function Full(props: Props) {
    return <Current {...props} />;
  }
  // 미리 받기는 실패해도 조용히 넘어간다. 칸을 열면 다시 받고, 그때의 실패는 칸이 말한다.
  const preload = () => void load().catch(() => undefined);
  return Object.assign(Full, { preload });
}
