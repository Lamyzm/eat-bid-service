/**
 * @module 책임: 기준 사업장이 이 학교에 넣은 공고에서 실제 낙찰 수와, 방식마다의 값을 대신 넣었다면 낙찰했을 수를 센다. 다시 매긴 등수는 서버가 준 것이고, 여기서는 건수만
 * 센다. 세는 단위는 공고다.
 */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { RECOMMENDED_SHORT } from '@/entities/value-method/utils/recommended-name';

import {
  modelNameOf,
  soleSourceOf,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCount {
  /** 사업장이 넣었고 eatbid 값도 있는 공고 수다. */
  readonly notices: number;
  /** `eatbid 추천`의 값으로 낙찰했을 공고 수다. */
  readonly picked: number;
  /** 추천이 그 공고 모두에서 한 방식과 같으면 그 방식이다. */
  readonly sole: SelectableValueMethod | null;
  /** 그 공고들과 그때의 추천 값이다. 최근 공고가 먼저다. */
  readonly pickedRounds: readonly {
    readonly round: Round;
    readonly rate: Rate;
    /** 그 달의 추천과 같은 방식이다. */
    readonly same: SelectableValueMethod | null;
    /** 실제로도 기준 사업장이 낙찰한 공고다. eatbid 값이 실제 낙찰보다 높을 수 있다. */
    readonly own: boolean;
  }[];
  readonly mine: number;
  /** 추천이 먼저이고, 추천과 같은 방식은 뺀 나머지가 뒤에 선다. */
  readonly methods: readonly {
    readonly key: string;
    readonly name: string;
    readonly sole: SelectableValueMethod | null;
    readonly won: number;
  }[];
}

export function countReplay(
  rounds: readonly Round[],
  values: EatbidValues,
  standing: OwnBusiness | null
): ReplayCount {
  const found = rounds.flatMap((round) => {
    const { picked, models } = values.of(round.auctionId);
    return picked === null ? [] : [{ round, picked, models }];
  });
  const party = standing?.supplierPartyId ?? null;
  const ownWin = (round: Round) => party !== null && round.win?.party === party;
  const pickedRounds = found
    .filter(({ picked }) => picked.won === true)
    .map(({ round, picked: { rate, same } }) => ({ round, rate, same, own: ownWin(round) }))
    .toReversed();
  const sole = soleSourceOf(
    values,
    found.map(({ round }) => round)
  );
  return {
    notices: found.length,
    picked: pickedRounds.length,
    sole,
    pickedRounds,
    mine: found.filter(({ round }) => ownWin(round)).length,
    methods: [
      { key: 'eatbid', name: RECOMMENDED_SHORT, sole, won: pickedRounds.length },
      ...values.modelIds
        .filter((modelId) => modelId !== sole)
        .map((modelId) => ({
          key: modelId,
          name: modelNameOf(modelId),
          sole: null,
          won: found.filter(({ models }) =>
            models.some((model) => model.modelId === modelId && model.won === true)
          ).length
        }))
    ]
  };
}
