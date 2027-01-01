/**
 * @module 책임: 이 학교 공고마다 실제로 넣은 값과 `eatbid 추천`, 그 값의 등수를 표의 줄로 만든다. 낙찰했을지는 서버가 센 것을 쓰고, 등수는 명단에서 그 사업장의 값만 바꿔
 * 센다.
 */
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';

import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { placeOf, pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCell {
  readonly rate: Rate;
  readonly won: boolean;
  readonly low: boolean;
  /** `2등`, `낙찰`, `하한미달`이다. 명단을 못 읽었으면 null이다. */
  readonly place: string | null;
}

export interface ReplayRow {
  readonly auctionId: string;
  readonly date: string;
  readonly bidderCount: number;
  readonly floor: Rate | null;
  readonly win: { readonly rate: Rate; readonly name: string } | null;
  /** 줄 이름의 차례와 같다. 그 값이 없으면 null이다. */
  readonly cells: readonly (ReplayCell | null)[];
}

export interface ReplayLine {
  readonly key: string;
  readonly name: string;
  readonly mine: boolean;
}

export interface ReplaySheet {
  readonly lines: readonly ReplayLine[];
  /** 최근 공고부터다. */
  readonly rows: readonly ReplayRow[];
}

/** 기준 사업장이 넣었고 eatbid 값도 있는 공고다. 머리의 낙찰 수도 이 공고에서 센다. */
export function replayedRounds(rounds: readonly Round[], values: EatbidValues): readonly Round[] {
  return rounds.filter(({ auctionId }) => values.of(auctionId).picked !== null);
}

function cellOf(round: Round, rate: Rate, won: boolean, party: string | null): ReplayCell {
  const place = placeOf(rate, round, party);
  const low = round.floor !== null && rate.at < round.floor.at;
  return {
    rate,
    won,
    low,
    place: won ? '낙찰' : low ? '하한미달' : place === null ? null : `${place}등`
  };
}

export function presentReplay(
  rounds: readonly Round[],
  values: EatbidValues,
  standing: OwnBusiness
): ReplaySheet {
  const party = standing.supplierPartyId;
  const rows = rounds.toReversed().map((round): ReplayRow => {
    const own = pointOf(round, party);
    const { picked } = values.of(round.auctionId);
    return {
      auctionId: round.auctionId,
      date: dotDateOf(round.openedAt),
      bidderCount: round.bidderCount,
      floor: round.floor,
      win: round.win,
      cells: [
        own === null
          ? null
          : cellOf(round, own, party !== null && round.win?.party === party, party),
        picked === null ? null : cellOf(round, picked.rate, picked.won === true, party)
      ]
    };
  });
  return {
    rows,
    lines: [
      { key: 'mine', name: standing.name, mine: true },
      { key: 'eatbid', name: RECOMMENDED_NAME, mine: false }
    ]
  };
}
