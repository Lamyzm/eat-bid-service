/** @module 책임: 값 방식마다의 지난 1년 성적을 칸에 설 이름·낙찰 수·막대로 옮긴다. 견준 공고가 없는 방식은 0건이 아니라 모름이다. */
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

export type MethodWire = MyValueMethodWinsV1Response['methods'][number];

export const SELECTED = 'selected';

/** 공고 상세 `eatbid 추천`에서 쓰는 이름과 같다. */
const NAMES = {
  selected: 'eatbid 추천',
  k2: 'eatbid K2',
  b0: 'eatbid B0',
  v6: 'eatbid V6'
} as const satisfies Record<MethodWire['method'], string>;

export interface MethodBar {
  readonly method: MethodWire['method'];
  readonly name: string;
  readonly won: number | null;
  readonly ratio: number;
}

export function methodName(method: MethodWire['method']): string {
  return NAMES[method];
}

/** 표에 보이는 값(`selected`)을 뺀 나머지 방식이다. */
export function methodBars(methods: readonly MethodWire[]): readonly MethodBar[] {
  const most = Math.max(1, ...methods.map(({ figures }) => figures.replayWon));
  return methods
    .filter(({ method }) => method !== SELECTED)
    .map(({ method, figures }) => ({
      method,
      name: methodName(method),
      won: figures.compared === 0 ? null : figures.replayWon,
      ratio: figures.compared === 0 ? 0 : figures.replayWon / most
    }));
}

/** 견준 공고가 없으면 null이다. */
export function selectedWins(methods: readonly MethodWire[]): number | null {
  const figures = methods.find(({ method }) => method === SELECTED)?.figures;
  return figures === undefined || figures.compared === 0 ? null : figures.replayWon;
}
