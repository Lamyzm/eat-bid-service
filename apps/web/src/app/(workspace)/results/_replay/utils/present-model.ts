/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 숫자 — 고른 방식의 낙찰, 비교한 공고, 실제 낙찰과 방식마다의 막대 — 를 값 방식 집계에서 옮긴다. 셈은 서버가 한 것을 그대로 쓴다. */
import type { MyValueMethodWinsV1Response, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { METHOD_NAME } from '@/app/(workspace)/results/_utils/methods';

export interface MethodBar {
  readonly key: 'actual' | ValueMethod;
  readonly name: string;
  readonly count: number;
  /** 가장 많은 막대를 1로 본 길이다. */
  readonly share: number;
  readonly tone: 'actual' | 'picked' | 'other';
}

export type ModelView =
  | { readonly kind: 'no-values' }
  | {
      readonly kind: 'counted';
      readonly won: number;
      readonly compared: number;
      readonly bars: readonly MethodBar[];
    };

export function modelView(
  { methods }: Pick<MyValueMethodWinsV1Response, 'methods'>,
  picked: ValueMethod
): ModelView {
  const own = methods.find(({ method }) => method === picked)?.figures;
  if (own === undefined || own.compared === 0) return { kind: 'no-values' };
  const shown = methods.filter(({ figures }) => figures.compared > 0);
  const most = Math.max(1, own.won, ...shown.map(({ figures }) => figures.replayWon));
  return {
    kind: 'counted',
    won: own.replayWon,
    compared: own.compared,
    bars: [
      {
        key: 'actual',
        name: '실제 낙찰',
        count: own.won,
        share: own.won / most,
        tone: 'actual'
      },
      ...shown.map(({ method, figures }) => ({
        key: method,
        name: METHOD_NAME[method],
        count: figures.replayWon,
        share: figures.replayWon / most,
        tone: method === picked ? ('picked' as const) : ('other' as const)
      }))
    ]
  };
}
