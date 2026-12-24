/**
 * @module 책임: 펼친 지난 낙찰의 공고 하나를 부르는 글 — 표 머리의 날짜와 해, 품목과 업체, 읽어 주는 한 문장 — 을 만든다.
 */
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatValuePercent } from '@/shared/lib/number-format';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

export interface RoundHead {
  readonly year: string | null;
  readonly day: string;
  readonly item: string | null;
  readonly firm: string | null;
}

export function yearOf(round: Round): string {
  return kstDateTextOf(instantMilliseconds(round.openedAt)).slice(0, 4);
}

/** 날짜순은 해가 바뀌는 자리에만 해를 적고, 비교는 떨어진 공고끼리라 늘 적는다. */
export function headOf(
  rounds: readonly Round[],
  index: number,
  { compare, items }: { readonly compare: boolean; readonly items: boolean }
): RoundHead | null {
  const round = rounds[index];
  if (round === undefined) return null;
  const date = kstDateTextOf(instantMilliseconds(round.openedAt));
  const year = `${date.slice(2, 4)}년`;
  if (compare)
    return {
      year: null,
      day: `${year} ${round.monthDay}`,
      item: itemText(round.items),
      firm: round.win?.name ?? null
    };
  const before = rounds[index - 1];
  return {
    year: before === undefined || yearOf(before) !== date.slice(0, 4) ? year : null,
    day: `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`,
    item: items ? itemText(round.items) : null,
    firm: null
  };
}

export function spokenRound(round: Round): string {
  const win = round.win;
  return `${round.monthDay} ${itemText(round.items)}${win === null ? '' : `, ${win.name} ${formatValuePercent(win.rate.text)} 낙찰`}`;
}
