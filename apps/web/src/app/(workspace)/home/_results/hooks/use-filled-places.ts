/**
 * @module 책임: 칸을 보는 동안 새 결과로 늘어난 네모의 자리를 기억해, 그 네모만 제 색으로 채워지게 한다. 사업장을 바꿔 달라진 그림은 새로 늘어난 것이 아니다.
 */
'use client';

import { useState } from 'react';

import type { ResultFigures } from '../utils/month-results';
import { filledPlaces } from '../utils/waffle';

const NONE: ReadonlySet<number> = new Set();

const isSame = (left: ResultFigures, right: ResultFigures) =>
  left.won === right.won &&
  left.aboveFloor === right.aboveFloor &&
  left.belowFloor === right.belowFloor;

/** @param scope 숫자가 어느 사업장의 것인가다. */
export function useFilledPlaces(figures: ResultFigures, scope: string) {
  const [seen, setSeen] = useState({ figures, scope, places: NONE });
  if (seen.scope !== scope || !isSame(seen.figures, figures))
    setSeen({
      figures,
      scope,
      places: seen.scope === scope ? filledPlaces(seen.figures, figures) : NONE
    });
  return {
    places: seen.places,
    /** 다 채운 뒤에 부른다. 표지를 남겨 두면 옆으로 비켰다 돌아온 칸에서 다시 채워진다. */
    clear: () => setSeen((now) => ({ ...now, places: NONE }))
  };
}
