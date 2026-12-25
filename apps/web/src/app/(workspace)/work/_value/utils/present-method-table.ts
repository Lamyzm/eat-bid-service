/** @module 책임: 펼친 `eatbid 추천`의 두 표 — 내가 넣은 값과 방식마다의 1년 합계, 달마다의 낙찰 건수 — 의 줄을 정한다. 견준 공고가 없으면 0건이 아니라 `–`다. */
import { valueModelWords } from '@eatbid/state-words';

import { formatEokWon, groupDigits } from '@/shared/lib/number-format';

import { methodName, SELECTED, type MethodWire } from './present-methods';

const MINE = 'mine';
const MINE_NAME = '내가 넣은 값';
const NONE = '–';

export interface MethodRow {
  readonly key: string;
  readonly name: string;
  readonly note: string;
  readonly compared: string;
  readonly won: string;
  readonly amount: string;
  /** 표에 보이는 값의 줄이다. */
  readonly shown: boolean;
}

export function methodRows(methods: readonly MethodWire[]): readonly MethodRow[] {
  const selected = methods.find(({ method }) => method === SELECTED)?.figures;
  const compared = selected?.compared ?? 0;
  return [
    {
      key: MINE,
      name: MINE_NAME,
      note: '실제 결과',
      compared: groupDigits(compared),
      won: selected === undefined || compared === 0 ? NONE : groupDigits(selected.won),
      amount:
        selected === undefined || compared === 0 ? NONE : formatEokWon(selected.wonAmount.amount),
      shown: false
    },
    ...methods.map(({ method, figures }) => ({
      key: method,
      name: methodName(method),
      note: method === SELECTED ? '달마다 선정한 방식의 값' : valueModelWords(method).description,
      compared: groupDigits(figures.compared),
      won: figures.compared === 0 ? NONE : groupDigits(figures.replayWon),
      amount: figures.compared === 0 ? NONE : formatEokWon(figures.replayAmount.amount),
      shown: method === SELECTED
    }))
  ];
}

export interface MonthCell {
  readonly key: string;
  readonly text: string;
  /** 가장 많은 달을 1로 본 막대다. 견준 공고가 없는 달은 null이다. */
  readonly ratio: number | null;
}

export interface MonthRow {
  readonly month: string;
  readonly name: string;
  readonly cells: readonly MonthCell[];
}

export function monthRows(methods: readonly MethodWire[]): {
  readonly columns: readonly string[];
  readonly rows: readonly MonthRow[];
} {
  const selected = methods.find(({ method }) => method === SELECTED);
  const lanes = [
    {
      key: MINE,
      name: MINE_NAME,
      wins: new Map(selected?.months.map(({ month, figures }) => [month, winsOf(figures, 'won')]))
    },
    ...methods.map(({ method, months }) => ({
      key: method as string,
      name: methodName(method),
      wins: new Map(months.map(({ month, figures }) => [month, winsOf(figures, 'replayWon')]))
    }))
  ];
  const most = Math.max(1, ...lanes.flatMap(({ wins }) => [...wins.values()].map((n) => n ?? 0)));
  return {
    columns: lanes.map(({ name }) => name),
    rows: (selected?.months ?? []).map(({ month }) => ({
      month,
      name: `${Number(month.slice(5))}월`,
      cells: lanes.map(({ key, wins }) => {
        const count = wins.get(month) ?? null;
        return {
          key,
          text: count === null ? NONE : groupDigits(count),
          ratio: count === null ? null : count / most
        };
      })
    }))
  };
}

function winsOf(
  figures: MethodWire['months'][number]['figures'],
  which: 'won' | 'replayWon'
): number | null {
  return figures.compared === 0 ? null : figures[which];
}
