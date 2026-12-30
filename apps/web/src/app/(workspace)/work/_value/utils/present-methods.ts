/** @module 책임: 값 방식마다의 지난 1년 성적을 칸에 설 이름·낙찰 수·막대로 옮긴다. 견준 공고가 없는 방식은 0건이 아니라 모름이다. */
import type {
  MyValueMethodWinsV1Response,
  SelectableValueMethod
} from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

export type MethodWire = MyValueMethodWinsV1Response['methods'][number];

export const SELECTED = 'selected';

const NAMES = {
  selected: RECOMMENDED_NAME,
  k2: 'eatbid K2',
  b0: 'eatbid B0',
  v6: 'eatbid V6'
} as const satisfies Record<MethodWire['method'], string>;

export interface MethodBar {
  readonly method: MethodWire['method'];
  readonly name: string;
  /** `eatbid 추천`과 합친 방식이다. 이름 뒤에 작게 붙인다. */
  readonly sole: SelectableValueMethod | null;
  readonly won: number | null;
  readonly ratio: number;
}

export function methodName(method: MethodWire['method']): string {
  return NAMES[method];
}

/** 방식 셋의 막대다. `eatbid 추천`이 그 가운데 하나와 같으면 그 막대가 `eatbid 추천`이고, 섞였으면 `eatbid 추천`은 칸의 큰 숫자에만 있다. */
export function methodBars(
  methods: readonly MethodWire[],
  sole: SelectableValueMethod | null
): readonly MethodBar[] {
  const most = Math.max(1, ...methods.map(({ figures }) => figures.replayWon));
  return methods
    .filter(({ method }) => method !== (sole ?? SELECTED))
    .map(({ method, figures }) => ({
      method,
      name: methodName(method),
      sole: method === SELECTED ? sole : null,
      won: figures.compared === 0 ? null : figures.replayWon,
      ratio: figures.compared === 0 ? 0 : figures.replayWon / most
    }));
}

/** 견준 공고가 없으면 null이다. */
export function selectedWins(methods: readonly MethodWire[]): number | null {
  const figures = methods.find(({ method }) => method === SELECTED)?.figures;
  return figures === undefined || figures.compared === 0 ? null : figures.replayWon;
}
