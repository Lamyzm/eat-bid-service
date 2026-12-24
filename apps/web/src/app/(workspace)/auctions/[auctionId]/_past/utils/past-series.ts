/**
 * @module 책임: 지난 낙찰 그림에 세울 값의 줄 — 실제 낙찰, 기준 사업장, eatbid 추천, 전국 값, 하한 — 을 회차마다 값을 찾는 꼴로 만든다. 전국 값은 사업장이
 * 넣지 않은 공고에만 있고 공고끼리 잇지 않는다.
 */
import {
  modelNameOf,
  NATIONAL_NAME,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface PastSeries {
  readonly key: string;
  /** 범례에 쓰는 이름이다. */
  readonly name: string;
  readonly look: PlotLook;
  /** 같은 품목과 하한율의 공고끼리 선으로 잇는가다. */
  readonly joined: boolean;
  readonly rateOf: (round: Round) => Rate | null;
  /** 값표 옆 이름이다. 회차마다 다를 수 있다(낙찰 업체, 그 달에 고른 방식). */
  readonly tagOf: (round: Round) => string;
}

/** 접힌 칸의 줄이다. 옆으로 벌려 서는 차례이기도 하다. 보이는 회차에 값이 하나도 없는 줄은 뺀다. */
export function faceSeries(
  rounds: readonly Round[],
  standing: OwnBusiness | null,
  values: EatbidValues
): readonly PastSeries[] {
  const party = standing?.supplierPartyId ?? null;
  const all: readonly PastSeries[] = [
    ...(standing === null
      ? []
      : [
          {
            key: 'mine',
            name: standing.name,
            look: LOOKS.mine,
            joined: true,
            rateOf: (round: Round) => pointOf(round, party),
            tagOf: () => standing.name
          }
        ]),
    {
      key: 'won',
      name: '실제 낙찰',
      look: LOOKS.won,
      joined: true,
      rateOf: (round) => round.win?.rate ?? null,
      tagOf: (round) => round.win?.name ?? '실제 낙찰'
    },
    {
      key: 'eatbid',
      name: 'eatbid 추천',
      look: LOOKS.k2,
      joined: true,
      rateOf: (round) => values.of(round.auctionId).picked?.rate ?? null,
      tagOf: (round) => {
        const picked = values.of(round.auctionId).picked;
        return picked === null ? 'eatbid 추천' : `eatbid ${modelNameOf(picked.modelId)}`;
      }
    },
    {
      key: 'national',
      name: NATIONAL_NAME,
      look: LOOKS.national,
      joined: false,
      rateOf: (round) =>
        pointOf(round, party) === null ? values.of(round.auctionId).national : null,
      tagOf: () => NATIONAL_NAME
    }
  ];
  return all.filter((series) => rounds.some((round) => series.rateOf(round) !== null));
}
