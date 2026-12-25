/**
 * @module 책임: 공고 하나의 명단 응답과 내 값을 다시 보기 한 편의 재료로 바꾼다. 낙찰 업체·순위·뽑힌 번호는 원천의 표시를, 하한미달은 서버의 원 단위 판정을 그대로
 * 쓰고 화면이 %끼리 견주어 다시 정하지 않는다(PDR-0040 결정 12).
 */
import type { AuctionRosterV1Response } from '@/api/auctions';
import { basePercent, type BasePercent } from '@/app/(workspace)/openings/_utils/base-percent';
import type { MyEntry, MyNotice, Recommended } from '@/app/(workspace)/openings/_utils/my-notices';
import type { OpeningNotice } from '@/app/(workspace)/openings/_utils/opening-notice';
import { compareInstants } from '@/shared/lib/instant-clock';
import { shortFirmName } from '@/shared/lib/short-firm-name';

import { baseRelative, wonAtRate } from './base-relative';
import { replayDraw, type ReplayDraw } from './replay-draw';
import { floorWonOf, toWon, type Won } from './won';

export interface ReplayBid {
  readonly id: string;
  /** 넣은 차례다(0부터). 그림의 가로 자리다. */
  readonly turn: number;
  readonly firm: string;
  readonly rate: BasePercent;
  /** 넣은 금액이다. 관측하지 못했으면 null이고 원 차이를 말하지 않는다. */
  readonly won: Won | null;
  readonly submittedAt: string | null;
  readonly belowFloor: boolean;
  readonly withdrawn: boolean;
  readonly awarded: boolean;
  /** 내 사업장이 넣은 값이다. */
  readonly mine: boolean;
  /** 원천의 순위다. 하한미달과 철회에는 대개 없다. */
  readonly rank: number | null;
  /** 고른 예비가격 번호다. `draw.balls`의 차례로 가리킨다. */
  readonly picks: readonly number[];
}

/** 낙찰 바로 다음 업체다. 가장 낮은 값이 아닌 업체가 낙찰되면 `3위`일 수 있다. */
export interface RunnerUp {
  readonly bid: ReplayBid;
  readonly place: string;
}

export interface Replay {
  readonly auctionId: string;
  /** 넣은 순서대로다. */
  readonly bids: readonly ReplayBid[];
  /** 금액이 낮은 순서다. 철회한 업체는 빼지만 낙찰 업체는 철회 표시가 있어도 남긴다. */
  readonly byAmount: readonly ReplayBid[];
  readonly withdrawn: readonly ReplayBid[];
  /** 낙찰 표시가 없는 공고는 null이다(`결과 모름`). */
  readonly winner: ReplayBid | null;
  readonly runnerUp: RunnerUp | null;
  /** 하한 위에 낙찰보다 낮은 값이 있다. */
  readonly lowerLost: boolean;
  readonly floor: {
    readonly rate: BasePercent;
    readonly won: Won;
    /** `90%`처럼 예정가격에 곱한 하한율이다. */
    readonly times: string;
    /** 눈금의 기준이 되는 하한율이다. 눈금 글이 `90%`처럼 떨어지게 정수로 반올림한다. 90%와 88%면 하루 그림의 상자와 같은 눈금이다. */
    readonly axis: number;
  };
  readonly planned: Won;
  /** 후보 금액이 없는 공고는 null이고 `고른 번호` 단계 없이 재생한다. */
  readonly draw: ReplayDraw | null;
  /** 내 사업장이 모두 철회한 공고는 null이다. 넣지 않은 공고처럼 낙찰과 2위의 차이를 말한다. */
  readonly mine: { readonly top: ReplayBid; readonly count: number } | null;
  readonly recommended: (BasePercent & { readonly won: Won; readonly wins: boolean }) | null;
  readonly belowFloorCount: number;
}

export interface ReplaySource {
  readonly notice: OpeningNotice;
  readonly roster: AuctionRosterV1Response;
  /** 그 공고에 넣은 내 사업장의 값이다. 고른 사업장으로 좁힌 뒤다. */
  readonly mine: MyNotice | null;
  /** 원천 업체 id로 내 사업장을 찾는다. 이름으로 찾지 않는다(AGENTS 2). */
  readonly businessOf: ReadonlyMap<string, string>;
}

type Row = AuctionRosterV1Response['rows'][number];

const UNNAMED_FIRM = '이름 없는 업체';

/** 예정가격이나 하한을 모르는 공고, 명단이 아직인 공고는 다시 볼 수 없어 null이다. */
export function replayOf({ notice, roster, mine, businessOf }: ReplaySource): Replay | null {
  const { baseAmount, floorRate } = notice.source;
  const { draw, award, rows } = roster;
  if (draw === undefined || draw.state === 'pending' || rows.length === 0) return null;
  if (floorRate === null || draw.floor === null || draw.plannedAmount === null) return null;
  const planned = toWon(draw.plannedAmount.amount);
  const base = toWon(baseAmount);
  const balls = draw.state === 'observed' ? replayDraw(draw.candidates) : null;
  const ownOf = ownEntries(rows, mine, businessOf);

  const bids = rows.toSorted(bySubmission).map((row, turn): ReplayBid => {
    const own = ownOf.get(row.submissionId)?.firm;
    const { name } = row.supplier;
    return {
      id: row.submissionId,
      turn,
      firm: own ?? (name === null ? UNNAMED_FIRM : shortFirmName(name)),
      rate: basePercent(baseRelative(row.bidRate.value, planned, base)),
      won: row.submittedAmount === null ? null : toWon(row.submittedAmount.amount),
      submittedAt: row.submittedAt,
      belowFloor: row.belowFloor === true,
      withdrawn: row.withdrawal !== null,
      awarded: award !== null && row.rosterOrdinal === award.rosterOrdinal,
      mine: own !== undefined,
      rank: row.rank,
      picks: balls === null ? [] : balls.picksOf(row.drawNumbers ?? [])
    };
  });
  const weights = new Map(
    rows.map((row) => [
      row.submissionId,
      row.submittedAmount === null
        ? wonAtRate(row.bidRate.value, planned)
        : toWon(row.submittedAmount.amount)
    ])
  );
  const weightOf = ({ id }: ReplayBid) => weights.get(id) ?? BigInt(0);
  const byAmount = (left: ReplayBid, right: ReplayBid) =>
    compareWon(weightOf(left), weightOf(right)) ||
    Number(right.awarded) - Number(left.awarded) ||
    left.turn - right.turn;

  const winner = bids.find(({ awarded }) => awarded) ?? null;
  const listed = bids.filter((bid) => !bid.withdrawn || bid.awarded).toSorted(byAmount);
  const placed = listed.filter((bid) => !bid.belowFloor || bid.awarded);
  const next =
    winner === null
      ? undefined
      : placed.find((bid) => !bid.awarded && weightOf(bid) >= weightOf(winner));
  const own = bids.filter((bid) => bid.mine);
  const top = topOf(own, byAmount, ({ id }) => ownOf.get(id) === mine?.top);
  const recommended = (top === null ? mine?.top : ownOf.get(top.id))?.recommended ?? null;
  return {
    auctionId: notice.auctionId,
    bids,
    byAmount: listed,
    withdrawn: bids.filter((bid) => bid.withdrawn && !bid.awarded).toSorted(byAmount),
    winner,
    runnerUp:
      next === undefined
        ? null
        : { bid: next, place: `${placeOf(next, winner) ?? placed.indexOf(next) + 1}위` },
    lowerLost:
      winner !== null && placed.some((bid) => !bid.awarded && weightOf(bid) < weightOf(winner)),
    floor: {
      rate: basePercent(draw.floor.rate.value),
      won: floorWonOf(floorRate, planned),
      times: `${Number(floorRate)}%`,
      axis: notice.standing === 'drawn' ? notice.group : Math.round(Number(floorRate))
    },
    planned,
    draw: balls,
    mine: top === null ? null : { top, count: own.length },
    recommended: recommended === null ? null : recommendedOf(recommended, winner),
    belowFloorCount: bids.filter(({ belowFloor }) => belowFloor).length
  };
}

/** 원천의 순위다. 금액이 같은 두 업체가 낙찰 업체와 같은 순위로 오면 `1위와 같은 금액`이 되므로 쓰지 않는다. */
const placeOf = ({ rank }: ReplayBid, winner: ReplayBid | null): number | null =>
  rank === winner?.rank ? null : rank;

/** 내가 낙찰받은 공고에서는 추천값이면 낙찰이었다고 말하지 않는다. */
function recommendedOf(
  { text, shownMilli, percent, won, wins }: Recommended,
  winner: ReplayBid | null
): Replay['recommended'] {
  return { text, shownMilli, percent, won: toWon(won), wins: wins && winner?.mine !== true };
}

/** 명단의 줄 가운데 내 사업장이 넣은 것이다. */
function ownEntries(
  rows: readonly Row[],
  mine: MyNotice | null,
  businessOf: ReadonlyMap<string, string>
): ReadonlyMap<string, MyEntry> {
  const entries = new Map(mine?.entries.map((entry) => [entry.businessId, entry]));
  return new Map(
    rows.flatMap(({ submissionId, supplier }) => {
      const businessId = businessOf.get(supplier.supplierPartyId);
      const entry = businessId === undefined ? undefined : entries.get(businessId);
      return entry === undefined ? [] : [[submissionId, entry] as const];
    })
  );
}

/**
 * 그림에 이름을 쓰는 내 값 하나다. 대표 사업장은 서버가 고르지만 서버의 규칙(PDR-0038 결정 9)은 철회를 모른다. 그 사업장이 철회했으면 남은 내 값에서 낙찰, 하한 위
 * 최저, 하한미달 최고 순서로 고른다.
 */
function topOf(
  own: readonly ReplayBid[],
  byAmount: (left: ReplayBid, right: ReplayBid) => number,
  isRepresentative: (bid: ReplayBid) => boolean
): ReplayBid | null {
  const live = own.filter((bid) => !bid.withdrawn || bid.awarded);
  const chosen = live.filter(isRepresentative);
  const sorted = (chosen.length > 0 ? chosen : live).toSorted(byAmount);
  return (
    sorted.find(({ awarded }) => awarded) ??
    sorted.find(({ belowFloor }) => !belowFloor) ??
    sorted.at(-1) ??
    null
  );
}

function compareWon(left: Won, right: Won): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

/** 넣은 시각을 모르는 업체는 맨 뒤에 둔다. 시각이 같으면 명단의 차례를 따른다. */
function bySubmission(left: Row, right: Row): number {
  if (left.submittedAt === null || right.submittedAt === null)
    return (
      Number(left.submittedAt === null) - Number(right.submittedAt === null) ||
      left.rosterOrdinal - right.rosterOrdinal
    );
  return (
    compareInstants(left.submittedAt, right.submittedAt) || left.rosterOrdinal - right.rosterOrdinal
  );
}
