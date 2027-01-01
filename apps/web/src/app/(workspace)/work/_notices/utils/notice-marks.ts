/**
 * @module 책임: 목록 줄의 오른쪽에 사업장마다의 값을 어떤 모양으로 세울지 정한다. 한 곳이면 값과 금액, 세 곳까지는 값 열, 그보다 많으면 사업장마다 작은 칸 하나다.
 * 작은 칸은 자리가 곧 사업장이라 값이 없는 사업장의 칸도 남는다.
 */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { ownFace, type AbsentReason, type OwnFace } from '@/entities/own-value/utils/own-value';
import { formatCount } from '@/shared/lib/number-format';

import { enteredCount, type OwnLine } from './notice-own';

/** 값을 숫자로 나란히 적을 수 있는 사업장 수다. 네 곳부터는 폭이 모자라 칸으로 바꾼다. */
const COLUMNS = 3;
/** 한 줄에 놓는 칸 수다. 넘으면 두 줄로 나눈다. */
const CELLS = 10;

export type MarkShape = 'one' | 'columns' | 'cells';

export function markShape(businesses: number): MarkShape {
  if (businesses <= 1) return 'one';
  return businesses <= COLUMNS ? 'columns' : 'cells';
}

/** 칸을 두 줄 이상으로 나눌 때는 줄마다 비슷한 수를 놓는다. 14곳이면 일곱 칸씩 두 줄이다. */
export function cellsPerRow(businesses: number): number {
  return Math.ceil(businesses / Math.ceil(businesses / CELLS));
}

export type Mark = 'entered' | 'offer' | 'none';

export interface MarkCell {
  readonly key: string;
  readonly mark: Mark;
}

export interface CellMarks {
  readonly cells: readonly MarkCell[];
  /** 칸 아래의 한마디다. 넣은 곳이 없고 추천만 있으면 범례가 말하므로 비운다. */
  readonly note: { readonly text: string; readonly isEntered: boolean } | null;
  /** 눈으로 보는 칸을 읽기 도구에 옮긴 글이다. */
  readonly spoken: string;
}

function markOf({ own: { entered, offer } }: OwnLine): Mark {
  if (entered !== null) return 'entered';
  return offer.kind === 'value' || offer.kind === 'locked' ? 'offer' : 'none';
}

/** 값이 하나도 없는 공고의 까닭이다. 곧 나올 값이 있으면 그것을 먼저 말한다. */
function absentWord(lines: readonly OwnLine[]): string {
  return NO_VALUE_WORD[
    lines.some(({ own }) => own.offer.kind === 'not-computed') ? 'not-computed' : 'not-offered'
  ];
}

export function cellMarks(lines: readonly OwnLine[]): CellMarks {
  const cells = lines.map((line, index) => ({
    key: line.businessId ?? String(index),
    mark: markOf(line)
  }));
  const entered = enteredCount(lines);
  const offers = cells.filter(({ mark }) => mark === 'offer').length;
  const note =
    entered > 0
      ? { text: `넣음 ${formatCount(entered, '곳')}`, isEntered: true }
      : offers > 0
        ? null
        : { text: absentWord(lines), isEntered: false };
  return {
    cells,
    note,
    spoken: offers === 0 ? '' : `eatbid 추천 ${formatCount(offers, '곳')}`
  };
}

/** 값 열 하나다. 숫자로 못 쓰는 사정은 짧은 말로 적는다. */
export interface ColumnMark {
  readonly key: string;
  readonly name: string;
  readonly face: OwnFace;
}

/** 모든 사업장에 값이 없으면 열마다 줄을 긋지 않고 까닭 한마디만 적는다. */
export function columnMarks(lines: readonly OwnLine[]):
  | { readonly kind: 'columns'; readonly marks: readonly ColumnMark[] }
  | {
      readonly kind: 'absent';
      readonly text: string;
    } {
  if (lines.every((line) => markOf(line) === 'none'))
    return { kind: 'absent', text: absentWord(lines) };
  return {
    kind: 'columns',
    marks: lines.map((line, index) => ({
      key: line.businessId ?? String(index),
      name: line.name,
      face: ownFace(line.own, true)
    }))
  };
}

export const absentText = (reason: AbsentReason): string => NO_VALUE_WORD[reason];
