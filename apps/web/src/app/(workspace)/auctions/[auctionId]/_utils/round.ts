/**
 * @module 책임: 학교의 지난 회차 응답을 그림과 표가 함께 쓰는 한 꼴로 바꾸고, 어떤 값이 그 공고에서 몇 등이었을지 센다. 등수는 하한 이상 가운데 낮은 값부터이고
 * 하한 아래는 0이다.
 */
import type { OrganizationRoundsRead } from '@/api/organizations';
import { compareInstants, instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { monthDayText } from './clock-text';
import { firmNameOf } from './names';
import { rateOf, type Rate } from './rate';

export interface RoundPoint {
  readonly party: string;
  readonly rate: Rate;
}

export interface Round {
  readonly auctionId: string;
  readonly openedAt: string;
  /** `11월 20일` */
  readonly monthDay: string;
  /** KST 달력일의 달이다(1~12). */
  readonly month: number;
  readonly items: readonly string[];
  readonly floorRate: string | null;
  /** 품목과 하한율이 같은 공고끼리만 값을 잇고 가운데 값을 낸다. */
  readonly cohort: string;
  readonly baseAmount: string;
  readonly floor: Rate | null;
  readonly win: {
    readonly party: string | null;
    readonly name: string;
    readonly rate: Rate;
  } | null;
  readonly failed: boolean;
  readonly bidderCount: number;
  /** 명단의 값이다. 서버가 싣는 최근 회차에만 있다. */
  readonly points: readonly RoundPoint[] | null;
}

type RoundsResponse = Extract<OrganizationRoundsRead, { kind: 'rounds' }>['response'];

/** 오래된 공고부터 늘어선다. 그림이 왼쪽에서 오른쪽으로 읽힌다. */
export function presentRounds(response: RoundsResponse): readonly Round[] {
  return response.rounds.map(roundOf).toReversed();
}

export const NO_ROUNDS: readonly Round[] = [];

/** 조회의 `select`에 그대로 준다. 부르는 자리에서 새 함수를 만들면 다시 그릴 때마다 회차를 모두 다시 바꾼다. */
export function roundsIn(found: OrganizationRoundsRead): readonly Round[] {
  return found.kind === 'rounds' ? presentRounds(found.response) : NO_ROUNDS;
}

function roundOf(round: RoundsResponse['rounds'][number]): Round {
  const { outcome, winner } = round;
  const winning = outcome.state === 'awarded' ? outcome.winning : null;
  const floorRate = round.floorRate?.value ?? null;
  return {
    auctionId: round.auctionId,
    openedAt: round.openedAt,
    monthDay: monthDayText(round.openedAt),
    month: Number(kstDateTextOf(instantMilliseconds(round.openedAt)).slice(5, 7)),
    items: round.items,
    floorRate,
    cohort: `${round.items.join(',')}|${floorRate ?? ''}`,
    baseAmount: round.baseAmount.amount,
    floor: round.floor === null ? null : rateOf(round.floor.rate.value),
    win:
      winning === null
        ? null
        : {
            party: winner?.supplierPartyId ?? null,
            name: firmNameOf(winner?.name ?? null),
            rate: rateOf(winning.rate.value)
          },
    failed: outcome.state === 'failed',
    bidderCount: round.bidderCount,
    points:
      round.points?.map((point) => ({
        party: point.supplierPartyId,
        rate: rateOf(point.rate.value)
      })) ?? null
  };
}

/** 이 시각보다 먼저 개찰한 회차다. 시각을 모르면 모두다. */
export function roundsBefore(rounds: readonly Round[], openedAt: string | null): readonly Round[] {
  return openedAt === null
    ? rounds
    : rounds.filter((round) => compareInstants(round.openedAt, openedAt) < 0);
}

/** 이 업체가 넣은 값이다. 여러 번 적힌 명단에서는 가장 낮은 값이 그 업체의 값이다. */
export function pointOf(round: Round, party: string | null): Rate | null {
  if (party === null) return null;
  return (
    round.points
      ?.filter((point) => point.party === party)
      .map(({ rate }) => rate)
      .reduce<Rate | null>((low, rate) => (low === null || rate.at < low.at ? rate : low), null) ??
    null
  );
}

/** 하한 이상으로 이 값보다 낮게 넣은 업체 다음 자리다. 한 업체가 여러 번 넣었어도 한 곳으로 센다. 같은 값은 같은 등수다. */
export function placeAmong(
  rate: Rate,
  floor: Rate,
  points: readonly RoundPoint[],
  skip: string | null
): number {
  const ahead = points.filter(
    (point) => point.party !== skip && point.rate.at >= floor.at && point.rate.at < rate.at
  );
  return 1 + new Set(ahead.map(({ party }) => party)).size;
}

/** 이 값을 넣었다면 몇 등인가다. 하한 아래는 0이고, 명단이나 하한을 모르면 null이다. `skip`은 값을 바꿔 넣는 업체라 세지 않는다. */
export function placeOf(rate: Rate, round: Round, skip: string | null): number | null {
  const { floor, points } = round;
  if (floor === null || points === null) return null;
  if (rate.at < floor.at) return 0;
  return placeAmong(rate, floor, points, skip);
}

/** 견줄 시각과 해가 다르면 해를 붙인다(`25년 6월 14일`). 견줄 시각은 `rounds-window`의 `yearBasis`가 정한다. */
export function recentDay(round: Round, basis: string | undefined): string {
  const year = yearOf(round);
  return basis === undefined || yearOf({ openedAt: basis }) === year
    ? round.monthDay
    : `${year.slice(2)}년 ${round.monthDay}`;
}

export function yearOf(round: Pick<Round, 'openedAt'>): string {
  return kstDateTextOf(instantMilliseconds(round.openedAt)).slice(0, 4);
}
