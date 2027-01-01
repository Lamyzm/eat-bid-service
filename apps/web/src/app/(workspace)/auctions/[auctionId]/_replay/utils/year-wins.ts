/**
 * @module 책임: 기준 사업장의 최근 1년 — 비교한 공고, 내 낙찰, `eatbid 추천`이었다면의 낙찰 — 을 값 방식 집계의 `selected` 줄에서 꺼내고, 칸의 갈래와 고른 달, 기준
 * 글을 정한다. 홈 `eatbid 값이었다면 낙찰`이 읽는 줄과 같아 한 사업장의 수가 두 화면에서 같다.
 */
import type {
  MyValueMethodWinsV1Response,
  ValueMethodFiguresWire
} from '@eatbid/contracts/api/v1/me';

import { monthTitle } from '@/shared/lib/kst-text';
import { formatCount } from '@/shared/lib/number-format';

export interface MonthWins {
  /** `2026-10` 꼴이다. */
  readonly month: string;
  readonly figures: ValueMethodFiguresWire;
}

export interface YearWins {
  readonly figures: ValueMethodFiguresWire;
  /** 이른 달부터 열둘이다. */
  readonly months: readonly MonthWins[];
}

export function yearWinsOf({ methods }: MyValueMethodWinsV1Response): YearWins {
  const selected = methods.find(({ method }) => method === 'selected');
  if (selected === undefined) throw new Error('값 방식 집계에 `selected` 줄이 없습니다.');
  return selected;
}

/** 비교한 공고가 없는 달은 고르지 않은 것과 같다. 사업장을 바꿔 그 달이 비어도 칸은 1년을 보인다. */
export function monthOf({ months }: YearWins, month: string | null): MonthWins | null {
  return months.find((entry) => entry.month === month && entry.figures.compared > 0) ?? null;
}

/** 넣은 공고가 없을 때와, 넣었지만 eatbid 값이 있는 공고가 없을 때를 함께 말한다. */
export const NOTHING_COMPARED = 'eatbid 값과 비교할 공고가 아직 없어요';

/** 두 숫자를 어디서 셌는지다. 넣은 공고 가운데 eatbid 값이 있는 공고만 비교한다. @param month 보고 있는 달이다. 한 해를 보면 null이다. */
export function basisText(month: string | null, compared: number): string {
  const basis = `비교한 공고 ${formatCount(compared)} 기준`;
  return month === null ? basis : `${monthTitle(month)}, ${basis}`;
}
