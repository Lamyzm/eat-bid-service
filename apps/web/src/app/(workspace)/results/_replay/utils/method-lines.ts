/** @module 책임: 값 방식 표의 줄 — 내가 넣은 값의 실제 결과, 방식마다의 낙찰 건수와 금액 — 을 정한다. */
import type { ValueMethod, ValueMethodFiguresWire } from '@eatbid/contracts/api/v1/me';

import { formatEokWon, groupDigits } from '@/shared/lib/number-format';

import { METHOD_NAME } from '@/app/(workspace)/results/_utils/methods';

export interface MethodLine {
  readonly method: ValueMethod | null;
  readonly name: string;
  readonly note: string;
  readonly won: string;
  readonly amount: string;
}

const METHOD_NOTE: Readonly<Record<ValueMethod, string>> = {
  selected: '사업장마다 그달에 고른 방식의 값',
  k2: '신경망이 공고마다 고른 값',
  b0: '지난 석 달 기록으로 정한 이번 달 값',
  v6: '금액대와 참여 업체 수별로 정한 값'
};

export function methodLines(
  methods: readonly { readonly method: ValueMethod; readonly figures: ValueMethodFiguresWire }[],
  own: ValueMethodFiguresWire
): readonly MethodLine[] {
  return [
    {
      method: null,
      name: '내가 넣은 값',
      note: '실제 결과',
      won: groupDigits(own.won),
      amount: formatEokWon(own.wonAmount.amount)
    },
    ...methods.map(({ method, figures }) => ({
      method,
      name: METHOD_NAME[method],
      note: METHOD_NOTE[method],
      won: figures.compared === 0 ? '–' : groupDigits(figures.replayWon),
      amount: figures.compared === 0 ? '–' : formatEokWon(figures.replayAmount.amount)
    }))
  ];
}
