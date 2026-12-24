/**
 * @module 책임: 기준 사업장이 이 학교에 넣은 공고에서 실제 낙찰 수와, 방식마다의 값을 대신 넣었다면 낙찰했을 수를 센다. 다시 매긴 등수는 서버가 준 것이고, 여기서는 건수만
 * 센다. 세는 단위는 공고다.
 */
import {
  modelNameOf,
  type EatbidValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface ReplayCount {
  /** 사업장이 넣었고 eatbid 값도 있는 공고 수다. */
  readonly notices: number;
  /** 그 달에 고른 방식의 값으로 낙찰했을 공고 수다. */
  readonly picked: number;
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
  return {
    notices: found.length,
    picked: found.filter(({ picked }) => picked.won === true).length,
    mine: found.filter(({ round }) => party !== null && round.win?.party === party).length,
    models: values.modelIds.map((modelId) => ({
      modelId,
      name: modelNameOf(modelId),
      won: found.filter(({ models }) =>
        models.some((model) => model.modelId === modelId && model.won === true)
      ).length
    }))
  };
}
