/**
 * @module 책임: 보는 조건(거르기·정렬·검색어·쪽)에 딸린 목록의 화면 상태를 든다. 조건이 바뀌면 비우고, 앞 조건으로 돌아와도 되살리지 않는다.
 */
'use client';

import { useState } from 'react';

/** `viewKey`는 보는 조건이고 `empty`는 비운 값이다. 바꾸는 함수는 앞 조건에서 시작한 명령이 늦게 끝나 불러도 지금 조건의 값을 건드리지 않는다. */
export function useViewState<Value>(viewKey: string, empty: Value) {
  const [state, setState] = useState({ viewKey, value: empty });
  // effect로 비우면 앞 조건의 값이 새 조건 위에 한 번 그려진다.
  if (state.viewKey !== viewKey) setState({ viewKey, value: empty });
  const update = (change: (value: Value) => Value) =>
    setState((latest) =>
      latest.viewKey === viewKey ? { viewKey, value: change(latest.value) } : latest
    );
  return [state.viewKey === viewKey ? state.value : empty, update] as const;
}
