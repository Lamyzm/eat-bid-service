/**
 * @module 책임: 첫 줄을 미리 고르는 판에서 고르지 않는 판으로 넘어갈 때 앞 판에서 골라 둔 자리를 푼다(#1326).
 *
 * Base UI는 `autoHighlight`를 꺼도 이미 골라 둔 순번을 그대로 둔다. `123456`을 `1234`로 줄이면 그 순번에 놓인 최근 찾은 곳이 골라진 채라 Enter가
 * 엉뚱한 화면을 연다. 목록이 비면 순번을 푸는 것이 Base UI의 동작이므로 넘어가는 한 번만 빈 목록을 준다.
 *
 * 앞 값을 `useDeferredValue`로 늦추지 않는다. 한 번 찾은 글로 되돌아가면 답이 이미 있어 지연 렌더 안에서 값이 바뀌는데, 그때는 React가 다시 늦추지
 * 않아 빈 목록이 빠진다. layout effect는 빈 목록을 그린 다음에만 앞 값을 놓고, 화면에 칠하기 전에 끝나 목록이 깜빡이지 않는다.
 */
import { useLayoutEffect, useState } from 'react';

import type { SearchGroup } from '../utils/search-options';

export function useFirstPick(picks: boolean, groups: readonly SearchGroup[]) {
  const [held, setHeld] = useState(picks);
  // oxlint-disable-next-line react/set-state-in-effect -- 맞추는 상대가 Base UI가 안에 쥔 순번이라, 빈 목록이 실제로 한 번 그려진 뒤에만 놓을 수 있다.
  useLayoutEffect(() => setHeld(picks), [picks]);
  return { autoHighlight: picks || held, items: held && !picks ? [] : groups };
}
