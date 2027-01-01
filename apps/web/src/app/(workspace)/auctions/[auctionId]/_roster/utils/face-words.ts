/**
 * @module 책임: 결과가 나온 공고의 첫 자리가 고른 사업장의 결과를 말하는 글 — 큰 글(낙찰, 등수, 하한미달, 안 넣음)과 그 아래 줄 — 을 명단에서 정한다. 차이는 두 값에서만
 * 내고, 금액 차이는 두 금액이 다 있을 때만 말한다. 넣지 않은 사업장은 마감 전에 받은 추천을 낙찰값 아래에 적는다.
 */
import { formatValuePercent, formatWon } from '@/shared/lib/number-format';
import { TINY_GAP } from '@/shared/lib/value-gap';

import { toUnits } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import {
  gapOf,
  gapPhrase,
  ratePercent,
  type Rate
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { ownRowIn, type RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { winningRoomOf, winsIn } from '@/app/(workspace)/auctions/[auctionId]/_utils/winning-room';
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

/**
 * 하한에 모자란 만큼이다. 몇 원만 모자라면 %는 하한과 같아지기도 해, 하한미달 아래에 같은 값이라고 적지 않는다. 하한 금액도 %에서 셈한 값이라 몇십 원까지
 * 어긋나므로(#1637), 0.001%p도 안 되는 차이는 금액으로 말하지 않는다.
 */
function shortOfFloor(mine: RosterRow, floor: Floor): readonly string[] {
  const gap = gapOf(mine.rate, floor.rate);
  if (gap.at === 0) return [`하한과 차이 ${TINY_GAP}`];
  const isTiny = Math.abs(gap.at) < 0.001;
  return present([gapPhrase('하한', gap), isTiny ? null : amountGap(mine.amount, floor.amount)]);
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
  /** 넣지 않은 사업장이 마감 전에 받은 추천이다. */
  readonly received: Rate | null;
}): FaceWords {
  const { rows, standingId, floor, absent, received } = input;
  const won = rows.find((row) => row.won) ?? null;
  const mine = standingId === null ? null : ownRowIn(rows, standingId);
  const winning = won === null ? null : `낙찰 ${formatValuePercent(won.rate.text)}`;

  if (mine === null)
    return {
      number: {
        kind: 'word',
        text: standingId === null ? '낙찰' : absent ? '안 넣음' : '결과 모름'
      },
      lines: present([
        winning,
        ...(received === null ? [] : receivedLines(received, won?.rate ?? null, floor))
      ])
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
      won === null
        ? []
        : present([
            // 1등이 철회하면 낙찰 업체보다 낮게 넣고도 낙찰하지 못한다.
            gapPhrase('낙찰값', gapOf(mine.rate, won.rate)),
            amountGap(mine.amount, won.amount)
          ])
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
      : gapPhrase(
          next.place === null ? '다음 업체' : `${next.place}등`,
          gapOf(mine.rate, next.rate)
        )
  ]);
}

/** 받은 추천과, 그 값이 어느 자리였는지다. `낙찰보다 낮은 값`이라고만 말하면 낙찰이었을 값인지 하한미달이었을 값인지 알 수 없다. */
function receivedLines(
  received: Rate,
  won: Rate | null,
  floor: Floor | null
): readonly (string | null)[] {
  const offer = `추천 ${ratePercent(received)}`;
  if (floor !== null && received.at < floor.rate.at)
    return [offer, gapPhrase('하한', gapOf(received, floor.rate))];
  if (won === null) return [offer];
  if (winsIn(winningRoomOf(floor?.rate ?? null, won), received))
    return [offer, '넣었으면 낙찰인 값'];
  // 하한을 모르면 낙찰보다 낮은 값이 어느 자리였는지도 모른다.
  return received.at < won.at ? [offer] : [offer, gapPhrase('낙찰값', gapOf(received, won))];
}
