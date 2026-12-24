/**
 * @module 책임: 값 방식 표의 줄을 정한다 — 내가 넣은 값, eatbid 추천, 방식 셋(K2·B0·V6)마다 낙찰 건수와 금액. 앞의 두 줄은 홈이 이미 센 숫자라 방식 숫자를 읽는
 * 동안에도 선다.
 */
import type { MyValueMethodWinsV1Response, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { formatCount, formatEokWon } from '@/shared/lib/number-format';

import { EATBID_NAME, type ReplayFigures } from './present-missed';

type Methods = MyValueMethodWinsV1Response['methods'];

export interface MethodRow {
  readonly name: string;
  /** 판의 숫자·막대·공고가 이 줄의 값에서 나왔다. */
  readonly shown: boolean;
  /** 아직 읽지 못했거나 그 방식의 값이 있던 공고가 없으면 null이다. `0건`(견줘 보니 하나도 없다)과 다른 말이다. */
  readonly figures: { readonly won: string; readonly amount: string } | null;
}

/** 공고 상세 `eatbid 추천`에서 쓰는 이름과 같다. */
const OTHER_METHODS = [
  ['k2', 'eatbid K2'],
  ['b0', 'eatbid B0'],
  ['v6', 'eatbid V6']
] as const satisfies readonly (readonly [ValueMethod, string])[];

export function methodRows(figures: ReplayFigures, methods: Methods | null): readonly MethodRow[] {
  return [
    {
      name: '내가 넣은 값',
      shown: false,
      figures: { won: formatCount(figures.won), amount: formatEokWon(figures.wonAmount.amount) }
    },
    { name: EATBID_NAME, shown: true, figures: replayText(figures) },
    ...OTHER_METHODS.map(([method, name]) => {
      const row = methods?.find((entry) => entry.method === method);
      return {
        name,
        shown: false,
        figures: row === undefined || row.figures.compared === 0 ? null : replayText(row.figures)
      };
    })
  ];
}

function replayText({ replayWon, replayAmount }: ReplayFigures): MethodRow['figures'] {
  return { won: formatCount(replayWon), amount: formatEokWon(replayAmount.amount) };
}
