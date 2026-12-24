/**
 * @module 책임: 이 공고 칸이 내 결과를 말하는 글 — 큰 글(등수, 하한미달, 안 넣음)과 그 아래 두 줄 — 을 명단에서 정한다. 낙찰값과의 차이는 두 값에서만 내고, 금액
 * 차이는 명단에 적힌 금액이 둘 다 있을 때만 말한다.
 */
import { withJosa } from '@/shared/lib/josa';
import { formatValuePercent, formatWon } from '@/shared/lib/number-format';

import { differenceOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import { gapOf, gapSize, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';

export interface FaceWords {
  readonly number:
    | { readonly kind: 'place'; readonly place: number }
    | { readonly kind: 'word'; readonly text: string };
  readonly lines: readonly string[];
}

/** 백 원 자리로 반올림한 금액 차이다. 백 원보다 가까우면 말하지 않는다. */
function amountGap(left: RosterRow, right: RosterRow): string | null {
  if (left.amount === null || right.amount === null) return null;
  const hundreds = Math.abs(Math.round(Number(differenceOf(left.amount, right.amount)) / 100));
  return hundreds === 0 ? null : `금액으로 약 ${formatWon(BigInt(hundreds * 100))} 차이`;
}

function present(lines: readonly (string | null)[]): readonly string[] {
  return lines.filter((line) => line !== null);
}

export function faceWords(input: {
  readonly rows: readonly RosterRow[];
  readonly standingId: string | null;
  readonly floor: Rate | null;
  readonly national: Rate | null;
  /** 기준 사업장이 넣지 않은 것을 안다. */
  readonly absent: boolean;
}): FaceWords {
  const { rows, standingId, floor, national, absent } = input;
  const won = rows.find((row) => row.won) ?? null;
  // 한 사업장이 두 번 적힌 명단에서는 낙찰한 줄이, 없으면 가장 낮은 줄이 결과다.
  const own = standingId === null ? [] : rows.filter((row) => row.businessId === standingId);
  const mine = own.find((row) => row.won) ?? own[0] ?? null;
  const winning = won === null ? null : `${won.name} 낙찰 ${formatValuePercent(won.rate.text)}`;

  if (mine === null)
    return {
      number: {
        kind: 'word',
        text: standingId === null ? '낙찰' : absent ? '안 넣음' : '결과 모름'
      },
      lines: present([
        winning,
        won === null || national === null ? null : nationalLine(national, won)
      ])
    };
  if (mine.low)
    return {
      number: { kind: 'word', text: '하한미달' },
      lines: present([
        floor === null ? null : `하한보다 ${gapSize(gapOf(mine.rate, floor))} 낮았어요`,
        winning
      ])
    };
  const next = rows.find((row) => row.party !== mine.party && row.rate.at > mine.rate.at);
  const lines =
    won === null
      ? []
      : mine.won
        ? [
            `낙찰 ${formatValuePercent(mine.rate.text)}`,
            next === undefined
              ? null
              : `${next.place === null ? '' : `${next.place}등 `}${next.name}보다 ${gapSize(gapOf(next.rate, mine.rate))} 낮았어요`
          ]
        : [againstWinner(mine, won), amountGap(mine, won)];
  return {
    number:
      mine.place === null
        ? { kind: 'word', text: '등수 모름' }
        : { kind: 'place', place: mine.place },
    lines: present(lines)
  };
}

/** 1등이 철회하면 낙찰 업체보다 낮게 넣고도 낙찰하지 못한다. */
function againstWinner(mine: RosterRow, won: RosterRow): string {
  const gap = gapOf(mine.rate, won.rate);
  if (gap.at === 0) return `${withJosa(won.name, '와/과')} 같은 값을 넣었어요`;
  return `${won.name}보다 ${gapSize(gap)} ${gap.at < 0 ? '낮았어요' : '높았어요'}`;
}

function nationalLine(national: Rate, won: RosterRow): string {
  const gap = gapOf(national, won.rate);
  if (gap.at === 0) return '전국 값이 낙찰값과 같아요';
  return `전국 값은 낙찰보다 ${gapSize(gap)} ${gap.at < 0 ? '낮아요' : '높아요'}`;
}
