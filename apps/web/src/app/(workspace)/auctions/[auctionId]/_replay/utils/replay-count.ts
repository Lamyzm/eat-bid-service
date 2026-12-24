/**
 * @module 책임: 기준 사업장이 이 학교에 넣은 공고에서 실제 낙찰 수와, 방식마다의 값을 대신 넣었다면 낙찰했을 수를 센다. 다시 매긴 등수는 서버가 준 것이고, 여기서는 건수만
 * 센다. 세는 단위는 공고다.
 */
import {
  modelNameOf,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCount {
  /** 사업장이 넣었고 eatbid 값도 있는 공고 수다. */
  readonly notices: number;
  /** 그 달에 고른 방식의 값으로 낙찰했을 공고 수다. */
  readonly picked: number;
  /** 그 공고들과 그때의 eatbid 값이다. 최근 공고가 먼저다. */
  readonly pickedRounds: readonly {
    readonly round: Round;
    readonly rate: Rate;
    /** 실제로도 기준 사업장이 낙찰한 공고다. eatbid 값이 실제 낙찰보다 높을 수 있다. */
    readonly own: boolean;
  }[];
  readonly mine: number;
  readonly models: readonly {
    readonly modelId: string;
    readonly name: string;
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
    .map(({ round, picked }) => ({ round, rate: picked.rate, own: ownWin(round) }))
    .toReversed();
  return {
    notices: found.length,
    picked: pickedRounds.length,
    pickedRounds,
    mine: found.filter(({ round }) => ownWin(round)).length,
    models: values.modelIds.map((modelId) => ({
      modelId,
      name: modelNameOf(modelId),
      won: found.filter(({ models }) =>
        models.some((model) => model.modelId === modelId && model.won === true)
      ).length
    }))
  };
}
