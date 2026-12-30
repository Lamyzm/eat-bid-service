/** @module 책임: `eatbid 값이었다면 낙찰` 칸의 숫자 — 고른 방식의 낙찰, 비교한 공고, 실제 낙찰과 방식마다의 막대 — 를 값 방식 집계에서 옮긴다. 셈은 서버가 한 것을 그대로 쓴다. */
import type {
  MyValueMethodWinsV1Response,
  SelectableValueMethod,
  ValueMethod
} from '@eatbid/contracts/api/v1/me';

import { METHOD_NAME } from '@/app/(workspace)/results/_utils/methods';
import { shownMethods } from '@/entities/value-method/utils/selected-source';

export interface MethodBar {
  readonly key: 'actual' | ValueMethod;
  readonly name: string;
  /** `eatbid 추천`과 합친 방식이다. 이름 뒤에 작게 붙인다. */
  readonly sole: SelectableValueMethod | null;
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
  {
    method: picked,
    sole
  }: { readonly method: ValueMethod; readonly sole: SelectableValueMethod | null }
): ModelView {
  const own = methods.find(({ method }) => method === picked)?.figures;
  if (own === undefined || own.compared === 0) return { kind: 'no-values' };
  const shown = methods.filter(
    ({ method, figures }) => figures.compared > 0 && shownMethods(sole).includes(method)
  );
  const most = Math.max(1, own.won, ...shown.map(({ figures }) => figures.replayWon));
  return {
    kind: 'counted',
    won: own.replayWon,
    compared: own.compared,
    bars: [
      {
        key: 'actual',
        name: '실제 낙찰',
        sole: null,
        count: own.won,
        share: own.won / most,
        tone: 'actual'
      },
      ...shown.map(({ method, figures }) => ({
        key: method,
        name: METHOD_NAME[method],
        sole: method === 'selected' ? sole : null,
        count: figures.replayWon,
        share: figures.replayWon / most,
        tone: method === picked ? ('picked' as const) : ('other' as const)
      }))
    ]
  };
}
