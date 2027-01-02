/**
 * @module 책임: 학교의 처음 공고부터 지금까지의 낙찰과 내 사업장이 넣은 값을, 해마다 한 열인 그림과 표가 쓰는 꼴로 바꾼다. 모르는 하한과 값은 빈 채로 둔다.
 */
import type { MyOrganizationBidsV1Response } from '@/api/account';
import type { OrganizationRoundHistoryRead } from '@/api/organizations';
import { rateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import { formatCount } from '@/shared/lib/number-format';

/** 낙찰이 나온 공고 하나다. 품목, 참여 업체 수, 낙찰 업체는 싣지 않는 조회라 모른다. */
export interface WholeRound {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly win: Rate;
  readonly floor: Rate | null;
  /** 첫 해의 1월 1일부터 몇 해째인가다(`2.5`는 셋째 해의 7월). 해마다 열의 폭이 같다. */
  readonly spot: number;
}

export interface WholeHistory {
  /** 오래된 공고부터다. */
  readonly rounds: readonly WholeRound[];
  /** 첫 공고의 해부터 마지막 공고의 해까지 빠짐없이다. */
  readonly years: readonly string[];
  /** 상한을 넘어 오래된 공고를 싣지 못한 학교의 전체 공고 수와 실은 공고 수다. 유찰된 공고도 센다. 다 실었으면 null이다. */
  readonly cut: { readonly from: number; readonly kept: number } | null;
}

/** 사업장 하나가 넣은 공고와 값이다. 값을 %로 옮길 수 없으면 null이다. */
export interface OwnHistory {
  readonly businessId: string;
  readonly rates: ReadonlyMap<string, Rate | null>;
}

export const NO_HISTORY: WholeHistory = { rounds: [], years: [], cut: null };
const MONTHS = 12;
const MONTH_DAYS = 31;

/** 조회의 `select`에 그대로 준다. */
export function wholeHistoryIn(found: OrganizationRoundHistoryRead): WholeHistory {
  if (found.kind === 'not-found') return NO_HISTORY;
  const { rounds, meta } = found.response;
  const awarded = rounds.filter(({ winning }) => winning !== null).toReversed();
  const [first] = awarded;
  const last = awarded.at(-1);
  if (first === undefined || last === undefined) return NO_HISTORY;
  const firstYear = Math.floor(yearsOf(first.openedAt));
  const count = Math.floor(yearsOf(last.openedAt)) - firstYear + 1;
  return {
    rounds: awarded.flatMap(({ auctionId, openedAt, winning, floor }) =>
      winning === null
        ? []
        : [
            {
              auctionId,
              openedAt,
              win: rateOf(winning.value),
              floor: floor === null ? null : rateOf(floor.value),
              spot: yearsOf(openedAt) - firstYear
            }
          ]
    ),
    years: Array.from({ length: count }, (_, index) => String(firstYear + index)),
    cut: meta.sampleCount > rounds.length ? { from: meta.sampleCount, kept: rounds.length } : null
  };
}

/** 원본 업체로 이어지지 않은 사업장은 넣었는지 알 수 없어 뺀다. 빈 줄로 세우면 넣지 않은 것으로 읽힌다. */
export function ownHistoryIn(response: MyOrganizationBidsV1Response): readonly OwnHistory[] {
  return response.businesses.flatMap(({ businessId, linked, bids }) =>
    linked
      ? [
          {
            businessId,
            rates: new Map(
              bids.map(({ auctionId, rate }) => [
                auctionId,
                rate === null ? null : rateOf(rate.value)
              ])
            )
          }
        ]
      : []
  );
}

/** KST 달력의 해에 달과 날을 소수로 더한다. 달마다 폭이 같아 해의 경계가 표의 열과 맞는다. */
function yearsOf(instant: string): number {
  const [year = 0, month = 1, day = 1] = kstDateTextOf(instantMilliseconds(instant))
    .split('-')
    .map(Number);
  return year + (month - 1 + (day - 1) / MONTH_DAYS) / MONTHS;
}

/** 이 공고가 서는 해의 열이다. */
export function yearIndexOf({ spot }: Pick<WholeRound, 'spot'>): number {
  return Math.floor(spot);
}

/** 전체 기간의 합계를 부르는 말이다. 오래된 공고가 빠졌으면 모두라고 부르지 않는다. */
export function spanName({ cut }: Pick<WholeHistory, 'cut'>): string {
  return cut === null ? '모두' : '최근';
}

/** 고르는 단추에 적는 건수다. */
export function wholeCount(history: WholeHistory): string {
  return `${spanName(history)} ${formatCount(history.rounds.length)}`;
}

/** 오래된 공고가 빠졌을 때만 전체 수를 함께 말한다. */
export function cutNote({ cut }: Pick<WholeHistory, 'cut'>): string | null {
  return cut === null
    ? null
    : `공고 ${formatCount(cut.from)} 가운데 최근 ${formatCount(cut.kept)}만 담았어요`;
}
