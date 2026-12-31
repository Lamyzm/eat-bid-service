/**
 * @module 책임: 지난 공고의 번호표 값을 공고마다 프로세스 안에서 재사용하는 port 장식자이며, 열쇠와 수명을 소유한다(ADR 0148 결정 9, ADR 0113 결정 3).
 *
 * 답을 정하는 재료 가운데 바뀌는 것은 열쇠에 넣는다: 기초금액, 묶음 구성, 업체마다의 K2. 이미 개찰한 공고의 번호는 더 저장하지 않으므로 열쇠에 없다.
 * 개찰 사실의 정정과, K2는 그대로인데 목록만 달라진 새 재생 성적은 수명이 지나야 보인다. 공고 사실이나 값 목록이 아직 없어 정하지 못한 답은 보관하지 않아,
 * 채워지는 대로 보인다. 답은 업체마다의 칸과 낙찰 여부뿐이고, 볼 수 있는 업체인지는 부르기 전에 use case가 판정한다.
 */
import { createHash } from "node:crypto";

import { hours, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

import { BoundedLifetimeCache } from "../../../../infrastructure/caching/bounded-lifetime-cache";
import type { PastGroup, PastSplitTarget } from "../../application/past-rounds";
import type { PastSplit, PastSplits } from "../../application/past-splits";

/** 개찰이 끝난 공고의 투찰은 좀처럼 바뀌지 않는다. 수명은 뒤늦은 정정이 보이기까지의 상한이다. */
const ENTRY_LIFETIME: ElapsedMilliseconds = hours(24);

/** 공고 × 묶음의 상한이다. 항목 하나는 업체 수만큼의 칸과 낙찰 여부라 수백 바이트다. */
const MAX_ENTRIES = 50_000;

export class CachedPastSplits implements PastSplits {
  readonly #known: BoundedLifetimeCache<Promise<PastSplit>>;

  constructor(private readonly source: PastSplits, clock: Clock, lifetime: ElapsedMilliseconds = ENTRY_LIFETIME, maxEntries: number = MAX_ENTRIES) {
    this.#known = new BoundedLifetimeCache(clock, lifetime, maxEntries);
  }

  async resolve(query: Parameters<PastSplits["resolve"]>[0]): Promise<ReadonlyMap<bigint, PastSplit>> {
    const groups = signatureOf(query.groups);
    const wanted = query.targets.map((target) => ({ target, key: keyOf(target, groups) }));
    const found = wanted.map(({ target, key }) => ({ target, key, split: this.#known.get(key) }));
    const missing = found.filter((entry) => entry.split === undefined);
    // 홈은 같은 공고를 한 화면에서 여러 번 묻는다. 계산이 끝나기 전에 온 물음도 같은 계산을 기다리게 약속을 넣는다.
    const computed = missing.length === 0 ? null : this.source.resolve({ ...query, targets: missing.map((entry) => entry.target) });
    const pending = missing.map(({ target, key }) => {
      const split = computed!.then((splits) => splits.get(target.auctionAttemptId) ?? null);
      this.#known.set(key, split);
      // 실패한 계산을 남기면 수명 동안 같은 실패가 되풀이된다.
      split.then((found) => { if (found === null || !found.settled) this.#known.delete(key); }, () => this.#known.delete(key));
      return [target.auctionAttemptId, split] as const;
    });
    const known = found.flatMap((entry) => entry.split === undefined ? [] : [[entry.target.auctionAttemptId, entry.split] as const]);
    return new Map(await Promise.all([...known, ...pending].map(async ([auction, split]) => [auction, await split] as const)));
  }
}

/** 요청 하나에서 모든 공고에 같은 재료라 한 번만 줄인다. 사업장이 열 곳이면 원문은 수백 자다. */
function signatureOf(groups: readonly PastGroup[]): string {
  const text = groups
    .map((group) => `${group.workspaceId}:${group.firms.map((firm) => `${firm.supplierPartyId}=${firm.businessNumbers.join("+")}`).sort().join(",")}`)
    .sort()
    .join(";");
  return createHash("sha256").update(text).digest("base64url").slice(0, 22);
}

function keyOf(target: PastSplitTarget, groups: string): string {
  const own = [...target.own].map(([party, { cell, won }]) => `${party},${cell},${won ? 1 : 0}`).sort().join(";");
  return `${target.auctionAttemptId}|${target.baseAmount.amount}|${groups}|${own}`;
}
