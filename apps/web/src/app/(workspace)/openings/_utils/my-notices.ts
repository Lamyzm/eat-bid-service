/**
 * @module 책임: 하루의 내 줄을 고른 사업장으로 좁혀 공고마다 묶고, 그 공고를 대표하는 값 하나를 정한다. 낙찰과 하한미달은 서버의 답을 쓰고 화면이 %로 다시
 * 판정하지 않는다.
 */
import type { MyOpeningDayV1Response } from '@eatbid/contracts/api/v1/me';

import { basePercent, recommendedPercent, type BasePercent } from './base-percent';

/** 내 사업장 하나가 그 공고에 넣은 값이다. */
export interface MyEntry {
  readonly businessId: string;
  readonly firm: string;
  readonly rate: BasePercent;
  /** 명단에 적힌 금액이다. 관측하지 못했으면 null이고 원 차이를 말하지 않는다. */
  readonly submittedWon: string | null;
  readonly awardedWon: string | null;
  readonly belowFloor: boolean;
  readonly won: boolean;
  /** 이 사업장에 낸 eatbid 추천이다. 없는 공고가 많다. */
  readonly recommended: Recommended | null;
}

export interface Recommended extends BasePercent {
  readonly won: string;
  /** 이 값을 넣었으면 낙찰이었다. 서버가 판정한다(PDR-0034). */
  readonly wins: boolean;
}

export interface MyNotice {
  readonly entries: readonly MyEntry[];
  /** 모든 공고를 볼 때 그 공고에 하나만 그리는 값이다. 넣었지만 금액을 모르는 공고는 null이다. */
  readonly top: MyEntry | null;
}

export type MyNotices = ReadonlyMap<string, MyNotice>;
type Row = MyOpeningDayV1Response['rows'][number];

/** @param picked 고른 사업장이다. 비면 계정의 모든 사업장이다. */
export function myNotices(
  rows: readonly Row[],
  picked: readonly string[],
  firmName: (businessId: string) => string
): MyNotices {
  const chosen = new Set(picked);
  const byAuction = new Map<string, Row[]>();
  for (const row of rows) {
    if (chosen.size > 0 && !chosen.has(row.businessId)) continue;
    const listed = byAuction.get(row.auctionId);
    if (listed === undefined) byAuction.set(row.auctionId, [row]);
    else listed.push(row);
  }
  return new Map(
    Array.from(byAuction, ([auctionId, listed]) => [auctionId, noticeOf(listed, firmName)])
  );
}

function noticeOf(rows: readonly Row[], firmName: (businessId: string) => string): MyNotice {
  const entries = rows
    .map((row) => entryOf(row, firmName))
    .filter((entry): entry is MyEntry => entry !== null);
  const representative = rows.find((row) => row.representative)?.businessId;
  const top =
    entries.find(({ businessId }) => businessId === representative) ??
    entries.toSorted(byStanding)[0] ??
    null;
  return { entries, top };
}

function entryOf(row: Row, firmName: (businessId: string) => string): MyEntry | null {
  const { own, replay, submittedAmount, awardedAmount } = row;
  if (own.value === null) return null;
  return {
    businessId: row.businessId,
    firm: firmName(row.businessId),
    rate: basePercent(own.value.rate.value),
    submittedWon: submittedAmount?.amount ?? null,
    awardedWon: awardedAmount?.amount ?? null,
    belowFloor: own.belowFloor === true,
    won: own.won,
    recommended:
      replay.state === 'value'
        ? {
            ...recommendedPercent(replay.value.rate.value),
            won: replay.value.amount.amount,
            wins: replay.won
          }
        : null
  };
}

/** 사업장을 좁혀 서버가 고른 대표가 빠졌을 때의 차례다: 낙찰, 하한 위에서 낮은 값, 하한미달 가운데 높은 값(PDR-0038 결정 9). */
function byStanding(left: MyEntry, right: MyEntry): number {
  if (left.won !== right.won) return left.won ? -1 : 1;
  if (left.belowFloor !== right.belowFloor) return left.belowFloor ? 1 : -1;
  const gap = left.rate.percent - right.rate.percent;
  return left.belowFloor ? -gap : gap;
}
