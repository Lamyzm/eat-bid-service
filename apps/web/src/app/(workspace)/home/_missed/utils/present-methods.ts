/**
 * @module 책임: 값 방식 표의 줄을 정한다 — 내가 넣은 값, eatbid 추천, 방식 셋(K2·B0·V6)마다 낙찰 건수와 금액. 앞의 두 줄은 홈이 이미 센 숫자라 방식 숫자를 읽는
 * 동안에도 선다. 1년 내내 고른 방식이 하나면 그 방식을 따로 세우지 않는다(#1406).
 */
import type { SelectableValueMethod, ValueMethodRowWire } from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import {
  monthSource,
  SOURCE_NAME,
  sourceRuns,
  shownMethods,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';
import { formatCount, formatEokWon } from '@/shared/lib/number-format';

import type { ReplayFigures } from './present-missed';

/** 값 방식마다의 1년과 달마다 숫자, 그리고 `eatbid 추천`이 어느 방식인가다. */
export interface MethodComparison {
  readonly methods: readonly Pick<ValueMethodRowWire, 'method' | 'figures' | 'months'>[];
  readonly source: SelectedSource;
}

/** 그달만 본 비교다. */
export function comparisonIn(
  { methods, source }: MethodComparison,
  month: string
): MethodComparison {
  return {
    methods: methods.flatMap(({ method, months }) => {
      const own = months.filter((entry) => entry.month === month);
      return own.map(({ figures }) => ({ method, figures, months: own }));
    }),
    source: {
      sole: monthSource(source, month),
      months: source.months.filter((entry) => entry.month === month)
    }
  };
}

export interface MethodRow {
  readonly name: string;
  /** `eatbid 추천`과 합친 방식이다. 이름 뒤에 작게 붙인다. */
  readonly sole: SelectableValueMethod | null;
  /** 방식이 섞인 해에 어느 달이 어느 방식인지다. */
  readonly note: string | null;
  /** 판의 숫자·막대·공고가 이 줄의 값에서 나왔다. */
  readonly shown: boolean;
  /** 아직 읽지 못했거나 그 방식의 값이 있던 공고가 없으면 null이다. `0건`(견줘 보니 하나도 없다)과 다른 말이다. */
  readonly figures: { readonly won: string; readonly amount: string } | null;
}

/** @param comparison 아직 읽지 못했으면 null이다. 고른 방식도 모르므로 방식 셋의 자리를 모두 둔다. */
export function methodRows(
  figures: ReplayFigures,
  comparison: MethodComparison | null
): readonly MethodRow[] {
  const sole = comparison?.source.sole ?? null;
  const others = shownMethods(sole).filter((method) => method !== 'selected');
  return [
    {
      name: '내가 넣은 값',
      sole: null,
      note: null,
      shown: false,
      figures: { won: formatCount(figures.won), amount: formatEokWon(figures.wonAmount.amount) }
    },
    {
      name: RECOMMENDED_NAME,
      sole,
      note: comparison === null ? null : sourceRuns(comparison.source),
      shown: true,
      figures: replayText(figures)
    },
    ...others.map((method) => {
      const row = comparison?.methods.find((entry) => entry.method === method);
      return {
        name: `eatbid ${SOURCE_NAME[method]}`,
        sole: null,
        note: null,
        shown: false,
        figures: row === undefined || row.figures.compared === 0 ? null : replayText(row.figures)
      };
    })
  ];
}

function replayText({ replayWon, replayAmount }: ReplayFigures): MethodRow['figures'] {
  return { won: formatCount(replayWon), amount: formatEokWon(replayAmount.amount) };
}
