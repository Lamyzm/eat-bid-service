/** @module 책임: 떨어져 있는 움직이는 그림 여섯과 화면을 덮는 대화창이 차례 하나를 함께 보게 한다(#1633). 차례를 정하는 계산은 `scene-turn`이 갖는다. */
'use client';

import { createContext, use, useMemo, useReducer, type Dispatch, type ReactNode } from 'react';

import { FIRST_TURN, takeTurn, type SceneTurn, type SceneTurnEvent } from '../utils/scene-turn';

interface SceneTurns {
  readonly turn: SceneTurn;
  readonly tell: Dispatch<SceneTurnEvent>;
}

const SceneTurnsContext = createContext<SceneTurns | null>(null);

export function useSceneTurns(): SceneTurns {
  const turns = use(SceneTurnsContext);
  if (turns === null) throw new Error('SceneTurns 밖에서 움직이는 그림의 차례를 볼 수 없다');
  return turns;
}

export function SceneTurns({ children }: { readonly children: ReactNode }) {
  const [turn, tell] = useReducer(takeTurn, FIRST_TURN);
  const value = useMemo(() => ({ turn, tell }), [turn]);
  return <SceneTurnsContext value={value}>{children}</SceneTurnsContext>;
}
