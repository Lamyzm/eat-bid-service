/**
 * @module 책임: 펼친 지난 낙찰의 공고 하나를 부르는 글 — 표 머리의 날짜와 해, 품목과 업체, 읽어 주는 한 문장 — 을 만든다.
 */
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { yearOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatValuePercent } from '@/shared/lib/number-format';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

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

/** 보이는 공고가 여러 해에 걸쳤다. 날짜만 적으면 어느 해인지 알 수 없다. */
export function spansYears(rounds: readonly Round[]): boolean {
  return new Set(rounds.map(yearOf)).size > 1;
}

/**
 * 날짜순은 해가 바뀌는 자리에만 해를 적고, 비교는 떨어진 공고끼리라 늘 적는다. 지금 연 공고의 머리에는 해 대신 `이 공고`가 서고, 밀린 해는 바로 다음 공고가 적는다.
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
  const starts = (at: number) => {
    const [before, here] = [rounds[at - 1], rounds[at]];
    return here !== undefined && (before === undefined || yearOf(before) !== yearOf(here));
  };
  const pushed = rounds[index - 1]?.auctionId === openId && starts(index - 1);
  return {
    open,
    year: !open && (starts(index) || pushed) ? year : null,
    day: `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`,
    item: items ? itemText(round.items) : null,
    firm: null
  };
}

export function spokenRound(round: Round): string {
  const win = round.win;
  return `${round.monthDay} ${itemText(round.items)}${win === null ? '' : `, ${win.name} ${formatValuePercent(win.rate.text)} 낙찰`}`;
}
