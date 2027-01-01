/**
 * @module 책임: 맨 위 칸의 사업장 칸 하나가 보일 것 — 이름, 값, 값 옆의 말, 다른 추천, 금액, 복사할 금액 — 의 꼴을 정하고, 열 곳을 넘으면 어느 사업장을 먼저 세울지 고른다.
 * 개찰 전의 값과 개찰 뒤의 등수가 같은 꼴로 선다.
 */
import type { AuctionStage } from './stage';

/** `received`는 넣지 않은 공고에서 받은 추천이다. 숫자는 추천의 색이고 옆의 `안 넣음`은 등수와 같은 색이다. */
export type CellNoteTone = 'plain' | 'offer' | 'received' | 'won';

export interface BusinessCell {
  readonly businessId: string;
  readonly name: string;
  /** 이용권이 없어 서버가 주지 않은 값은 잠금, 낼 값이 없으면 빈 값이다. 빈 값의 까닭은 읽기 도구에 들린다. */
  readonly main:
    | { readonly kind: 'value'; readonly text: string }
    | { readonly kind: 'locked' }
    | { readonly kind: 'none'; readonly reason: string };
  /** 값 옆의 말(`넣음`, `추천`, `3등`)과 값의 색이다. 섞이지 않아 나눌 것이 없으면 null이고, 색만 두면 말이 null이다. */
  readonly note: { readonly text: string | null; readonly tone: CellNoteTone } | null;
  /** 넣은 값과 다른 추천이다. */
  readonly suggested: string | null;
  /** 보이는 값의 금액이다. */
  readonly amount: string | null;
  /** 넣을 때 쓸 추천 금액이다. 마감이 지났거나 추천이 없으면 null이다. */
  readonly copy: { readonly digits: string; readonly text: string } | null;
}

/** 두 줄에 서는 칸 수다. 넘으면 마지막 칸이 나머지를 편다. */
export const MOST_CELLS = 10;
/** 이 수까지는 칸이 커서 금액도 함께 선다. */
const FEW = 5;

export const isFew = (count: number) => count <= FEW;
/** 칸에 다 서지 못하는 수다. */
export const isPaged = (count: number) => count > MOST_CELLS;

/**
 * 사업장 칸을 세우는가다. 개찰 전 한 곳의 값은 옆자리가 이미 크게 말하므로 칸을 두지 않는다. 결과가 나온 공고는 한 곳도 넣은 값을 칸에서 읽는다. 그리는 칸과 휴대폰 높이가 같은
 * 답을 쓴다.
 */
export function standsInCells(input: {
  readonly stage: AuctionStage | null;
  readonly count: number;
  /** 넣은 값이나 마감 전에 받은 추천이 있는 사업장이 있다. */
  readonly hasValues: boolean;
}): boolean {
  const { stage, count, hasValues } = input;
  if (count > 1) return true;
  return stage === 'opened' ? count > 0 : stage === 'failed' && hasValues;
}

export interface CellPage {
  readonly shown: readonly BusinessCell[];
  /** 마지막 칸이 말하는 나머지 사업장 수다. */
  readonly rest: number;
}

/** 고른 사업장은 늘 보인다. 뒤에 있으면 마지막 자리에 세운다. */
export function cellPage(cells: readonly BusinessCell[], standingId: string | null): CellPage {
  if (!isPaged(cells.length)) return { shown: cells, rest: 0 };
  const first = cells.slice(0, MOST_CELLS - 1);
  const standing = cells.find(({ businessId }) => businessId === standingId);
  const shown =
    standing === undefined || first.includes(standing) ? first : [...first.slice(0, -1), standing];
  return { shown, rest: cells.length - shown.length };
}
