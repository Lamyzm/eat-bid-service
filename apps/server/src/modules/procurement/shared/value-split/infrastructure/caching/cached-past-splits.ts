/**
 * @module 책임: 지난 공고의 나눈 값을 공고마다 프로세스 안에서 재사용하는 port 장식자이며, 열쇠와 수명을 소유한다(ADR 0142, ADR 0113 결정 3).
 *
 * 열쇠에 공고와 그 공고의 업체·모델 값 칸·배정 기록 칸이 모두 들어 있어, 새 재생 성적이나 새 배정으로 칸이 바뀌면 열쇠가 바뀐다. 열쇠에 없는 재료는 개찰 사실뿐이고
 * 그 정정은 수명이 지나야 보인다. 개찰 사실을 아직 찾지 못한 공고는 보관하지 않아 수집되는 대로 보인다. 답은
 * 공개 개찰 사실에서 셈한 칸과 낙찰 여부뿐이고 계정 번호를 담지 않는다. 볼 수 있는 업체인지는 부르기 전에 use case가 판정한다.
 */
import { hours, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

import { BoundedLifetimeCache } from "../../../../infrastructure/caching/bounded-lifetime-cache";
import type { PastSplit, PastSplits, PastSplitTarget } from "../../application/past-splits";

/** 개찰이 끝난 공고의 투찰은 좀처럼 바뀌지 않는다. 수명은 뒤늦은 정정이 보이기까지의 상한이다. */
const ENTRY_LIFETIME: ElapsedMilliseconds = hours(24);

/** 공고 × 계정 업체 묶음의 상한이다. 항목 하나는 업체 수만큼의 칸과 낙찰 여부라 수백 바이트다. */
const MAX_ENTRIES = 50_000;

export class CachedPastSplits implements PastSplits {
  readonly #known: BoundedLifetimeCache<Promise<PastSplit>>;

  constructor(private readonly source: PastSplits, clock: Clock, lifetime: ElapsedMilliseconds = ENTRY_LIFETIME, maxEntries: number = MAX_ENTRIES) {
    this.#known = new BoundedLifetimeCache(clock, lifetime, maxEntries);
  }

  async resolve(input: Parameters<PastSplits["resolve"]>[0]): Promise<ReadonlyMap<bigint, PastSplit>> {
    const wanted = input.targets.map((target) => ({ target, key: keyOf(target) }));
    const found = wanted.map(({ target, key }) => ({ target, key, split: this.#known.get(key) }));
    const missing = found.filter((entry) => entry.split === undefined);
    // 홈은 같은 공고를 한 화면에서 여러 번 묻는다. 계산이 끝나기 전에 온 물음도 같은 계산을 기다리게 약속을 넣는다.
    const computed = missing.length === 0 ? null : this.source.resolve({ ...input, targets: missing.map((entry) => entry.target) });
    const pending = missing.map(({ target, key }) => {
      const split = computed!.then((splits) => splits.get(target.auctionAttemptId) ?? null);
      this.#known.set(key, split);
      // 실패한 계산을 남기면 수명 동안 같은 실패가 되풀이된다.
      split.then((found) => { if (found === null) this.#known.delete(key); }, () => this.#known.delete(key));
      return [target.auctionAttemptId, split] as const;
    });
    const known = found.flatMap((entry) => entry.split === undefined ? [] : [[entry.target.auctionAttemptId, entry.split] as const]);
    return new Map(await Promise.all([...known, ...pending].map(async ([auction, split]) => [auction, await split] as const)));
  }
}

/** 계정 업체 전부가 아니라 이 공고에서 값이나 기록이 있는 업체만 담는다. 답이 그 업체들로만 정해지고, 사업장을 새로 등록해도 넣지 않은 공고는 그대로 쓴다. */
function keyOf(target: PastSplitTarget): string {
  const firms = target.firms
    .map((firm) => [
      firm.supplierPartyId, firm.registeredBusinessId, firm.ownCell ?? "", firm.recorded === null ? "" : `${firm.recorded.cell}#${firm.recorded.sequence}`,
      firm.carriedCell ?? "", firm.elsewhereCell ?? "",
    ].join(","))
    .sort();
  return `${target.auctionAttemptId}|${target.baseAmount.amount}|${firms.join(";")}|${[...target.reservedCells].sort().join(",")}`;
}
