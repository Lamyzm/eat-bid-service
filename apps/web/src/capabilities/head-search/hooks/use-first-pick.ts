/**
 * @module 책임: 첫 줄을 미리 고르는 판에서 고르지 않는 판으로 넘어갈 때 앞 판에서 골라 둔 자리를 푼다(#1326).
 *
 * Base UI는 `autoHighlight`를 꺼도 이미 골라 둔 순번을 그대로 둔다. `706941`을 `7069`로 줄이면 그 순번에 놓인 최근 찾은 곳이 골라진 채라 Enter가
 * 엉뚱한 화면을 연다. 목록이 비면 순번을 푸는 것이 Base UI의 동작이므로 넘어가는 한 번만 빈 목록을 준다. 지연값은 앞 값으로 한 번 그린 뒤 따라오므로
 * 그 한 번이 된다.
 */
import { useDeferredValue } from 'react';

import type { SearchGroup } from '../utils/search-options';

export function useFirstPick(picks: boolean, groups: readonly SearchGroup[]) {
  const held = useDeferredValue(picks);
  return { autoHighlight: picks || held, items: held && !picks ? [] : groups };
}
