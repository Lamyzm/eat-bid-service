/**
 * @module 책임: 결과가 나온 공고의 첫 자리가 고른 사업장의 결과를 말하는 글 — 큰 글(낙찰, 등수, 하한미달, 안 넣음)과 그 아래 두 줄 — 을 명단에서 정한다. 차이는
 * 두 값에서만 내고, 금액 차이는 두 금액이 다 있을 때만 말한다.
 */
import { formatValuePercent, formatWon } from '@/shared/lib/number-format';

import { toUnits } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import { gapOf, gapSize, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { ownRowIn, type RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { wonDigits, wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';

export interface FaceWords {
  readonly number:
    | { readonly kind: 'place'; readonly place: number }
    | { readonly kind: 'word'; readonly text: string };
  readonly lines: readonly string[];
}

export interface Floor {
  readonly rate: Rate;
  readonly amount: string;
}

/** 두 금액의 차이다. 같으면 말하지 않는다. */
function amountGap(left: string | null, right: string | null): string | null {
  if (left === null || right === null) return null;
  const won = toUnits(wonDigits(left), 0) - toUnits(wonDigits(right), 0);
  if (won === BigInt(0)) return null;
  return `${formatWon(won < BigInt(0) ? -won : won)} 차이`;
}

/** 1등이 철회하면 낙찰 업체보다 낮게 넣고도 낙찰하지 못한다. */
function gapText(subject: string, gap: Rate): string {
  return `${subject}보다 ${gapSize(gap)} ${gap.at < 0 ? '낮은' : '높은'} 값`;
}

/**
 * 하한에 몇 원 모자라면 %가 하한과 같다. 이때는 차이를 말하지 않는다. 하한 금액도 그 %에서 셈한 값이라 몇 원 차이를 가르지 못한다(#1637).
 */
function shortOfFloor(mine: RosterRow, floor: Floor): readonly string[] {
  const gap = gapOf(mine.rate, floor.rate);
  return gap.at === 0 ? [] : present([gapText('하한', gap), amountGap(mine.amount, floor.amount)]);
}

function present(lines: readonly (string | null)[]): readonly string[] {
  return lines.filter((line) => line !== null);
}

export function faceWords(input: {
  readonly rows: readonly RosterRow[];
  readonly standingId: string | null;
  readonly floor: Floor | null;
  /** 고른 사업장이 넣지 않은 것을 안다. 명단에 없다고 넣지 않은 것은 아니다. */
  readonly absent: boolean;
}): FaceWords {
  const { rows, standingId, floor, absent } = input;
  const won = rows.find((row) => row.won) ?? null;
  const mine = standingId === null ? null : ownRowIn(rows, standingId);
  const winning = won === null ? null : `낙찰 ${formatValuePercent(won.rate.text)}`;

  if (mine === null)
    return {
      number: {
        kind: 'word',
        text: standingId === null ? '낙찰' : absent ? '안 넣음' : '결과 모름'
      },
      lines: present([winning])
    };
  if (mine.low)
    return {
      number: { kind: 'word', text: '하한미달' },
      lines: floor === null ? [] : shortOfFloor(mine, floor)
    };
  if (mine.won) return { number: { kind: 'word', text: '낙찰' }, lines: winnerLines(rows, mine) };
  return {
    number:
      mine.place === null
        ? { kind: 'word', text: '등수 모름' }
        : { kind: 'place', place: mine.place },
    lines:
      won === null ? [] : present([againstWinner(mine, won), amountGap(mine.amount, won.amount)])
  };
}

/** 바로 다음 업체의 이름은 펼친 명단에 있다. 이름까지 적으면 첫 자리가 사업장마다 넓어졌다 좁아진다. */
function winnerLines(rows: readonly RosterRow[], mine: RosterRow): readonly string[] {
  const next = rows.find((row) => row.party !== mine.party && row.rate.at > mine.rate.at);
  return present([
    mine.amount === null
      ? `낙찰 ${formatValuePercent(mine.rate.text)}`
      : `낙찰 금액 ${wonText(mine.amount)}`,
    next === undefined
      ? null
      : gapText(next.place === null ? '다음 업체' : `${next.place}등`, gapOf(mine.rate, next.rate))
  ]);
}

function againstWinner(mine: RosterRow, won: RosterRow): string {
  const gap = gapOf(mine.rate, won.rate);
  return gap.at === 0 ? '낙찰값과 같은 값' : gapText('낙찰값', gap);
}
