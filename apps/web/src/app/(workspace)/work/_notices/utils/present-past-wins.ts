/** @module 책임: 학교의 지난 회차에서 낙찰값이 있는 것만 골라, 하한부터 낙찰값까지의 띠와 eatbid 값이 설 자리(%)를 정한다. */
import type { OrganizationRoundsV1Response } from '@eatbid/contracts/api/v1/organizations';

import { formatValuePercent } from '@/shared/lib/number-format';

import { kstDayOf } from '@/app/(workspace)/work/_utils/day-text';

/** 띠의 양 끝이 판 끝에 닿지 않게 두는 여백이다(기초금액 대비 %). */
const MARGIN = 0.15;

export interface PastWin {
  readonly id: string;
  /** `9.17` */
  readonly day: string;
  readonly percent: string;
  readonly at: number;
  /** 그날 하한의 자리다. 하한을 모르면 띠 없이 점만 선다. */
  readonly floorAt: number | null;
}

export interface PastWins {
  readonly wins: readonly PastWin[];
  readonly eatbid: readonly { readonly percent: string; readonly at: number }[];
}

/** @param eatbid 이 공고에서 보이는 eatbid 값이다(`90.012%`). 가려진 값은 넘기지 않는다. */
export function presentPastWins(
  { rounds }: OrganizationRoundsV1Response,
  eatbid: readonly string[]
): PastWins {
  const won = rounds.flatMap(({ auctionId, openedAt, floor, outcome }) =>
    outcome.state === 'awarded' && outcome.winning !== null
      ? [{ auctionId, openedAt, floor, rate: outcome.winning.rate.value }]
      : []
  );
  // 그림의 자리만 정하는 셈이라 부동소수점으로 충분하다. 글자로 적는 값은 서버 글을 그대로 쓴다.
  const marks = eatbid.map((percent) => ({ percent, value: Number(percent.replace('%', '')) }));
  const all = [...won.map(({ rate }) => Number(rate)), ...marks.map(({ value }) => value)];
  const low = Math.min(...all) - MARGIN;
  const high = Math.max(...all) + MARGIN;
  const place = (value: number) => Math.max(0, ((value - low) / (high - low)) * 100);
  return {
    wins: won.map(({ auctionId, openedAt, floor, rate }) => {
      const day = kstDayOf(openedAt);
      return {
        id: auctionId,
        day: `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`,
        percent: formatValuePercent(rate),
        at: place(Number(rate)),
        floorAt: floor === null ? null : place(Number(floor.rate.value))
      };
    }),
    eatbid: marks.map(({ percent, value }) => ({ percent, at: place(value) }))
  };
}
