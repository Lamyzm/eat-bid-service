/**
 * @module 책임: 지난 낙찰의 공고 하나를 부르는 글 — 접힌 그림의 열 이름, 펼친 표 머리의 날짜와 해, 품목과 업체, 읽어 주는 한 문장 — 을 만든다.
 */
import { dotDayOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { yearOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatValuePercent } from '@/shared/lib/number-format';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import type { PastColumn } from './past-plot';

export interface RoundHead {
  /** 지금 연 공고다. 다른 공고를 골라도 이 표시는 남는다. */
  readonly open: boolean;
  readonly year: string | null;
  readonly day: string;
  readonly item: string | null;
  readonly firm: string | null;
}

/** 지금 연 공고의 머리에 적는 말이다. */
export const OPEN_NOTICE = '이 공고';

/**
 * 접힌 그림의 열 이름이다. 달로 부르고, 같은 해의 같은 달이 두 번 서면 그 둘은 날짜로 부른다(`12.1`, `12.31`). 하한율 표지가 붙은 공고가 나란히 서면 `12.31 88%`가
 * 이웃에 닿아 달로 부른다. 지난 공고가 두 해에 걸치면 펼친 표의 머리(`headOf`)처럼 해가 바뀌는 자리에만 해를 적는다(`26년 8월`, `26.1.5`).
 */
export function columnNames(
  columns: readonly Pick<PastColumn, 'round' | 'note'>[],
  openId: string
): readonly string[] {
  const past = columns.map(({ round }) => round).filter(({ auctionId }) => auctionId !== openId);
  const multiYear = spansYears(past);
  /** `이 공고` 열에는 표지를 적지 않는다. */
  const isNoted = (index: number) => {
    const column = columns[index];
    return column !== undefined && column.note !== null && column.round.auctionId !== openId;
  };
  return columns.map(({ round, note }, index) => {
    if (round.auctionId === openId) return OPEN_NOTICE;
    const year = yearOf(round);
    const isTwice =
      past.filter((other) => other.month === round.month && yearOf(other) === year).length > 1;
    const isTight = isNoted(index) && (isNoted(index - 1) || isNoted(index + 1));
    const isDated = isTwice && !isTight;
    const name = isDated ? dotDayOf(round.openedAt) : `${round.month}월`;
    const before = past[past.findIndex(({ auctionId }) => auctionId === round.auctionId) - 1];
    const startsYear = multiYear && (before === undefined || yearOf(before) !== year);
    const short = year.slice(2);
    const titled = !startsYear ? name : isDated ? `${short}.${name}` : `${short}년 ${name}`;
    return note === null ? titled : `${titled} ${note}`;
  });
}

/** 보이는 공고가 여러 해에 걸쳤다. 날짜만 적으면 어느 해인지 알 수 없다. */
export function spansYears(rounds: readonly Round[]): boolean {
  return new Set(rounds.map(yearOf)).size > 1;
}

/**
 * 날짜순은 해가 바뀌는 자리에만 해를 적고, 비교는 떨어진 공고끼리라 늘 적는다. 지금 연 공고의 머리에는 해 자리에 `이 공고`가 서므로 해를 날짜 앞에 붙인다.
 */
export function headOf(
  rounds: readonly Round[],
  index: number,
  {
    compare,
    items,
    openId
  }: { readonly compare: boolean; readonly items: boolean; readonly openId: string }
): RoundHead | null {
  const round = rounds[index];
  if (round === undefined) return null;
  const date = kstDateTextOf(instantMilliseconds(round.openedAt));
  const year = `${date.slice(2, 4)}년`;
  const open = round.auctionId === openId;
  if (compare)
    return {
      open,
      year: null,
      day: `${year} ${round.monthDay}`,
      item: itemText(round.items),
      firm: round.win?.name ?? null
    };
  const before = rounds[index - 1];
  const starts = before === undefined || yearOf(before) !== yearOf(round);
  const day = dotDayOf(round.openedAt);
  return {
    open,
    year: starts && !open ? year : null,
    day: starts && open ? `${date.slice(2, 4)}.${day}` : day,
    item: items ? itemText(round.items) : null,
    firm: null
  };
}

export function spokenRound(round: Round): string {
  const win = round.win;
  return `${round.monthDay} ${itemText(round.items)}${win === null ? '' : `, ${win.name} ${formatValuePercent(win.rate.text)} 낙찰`}`;
}
