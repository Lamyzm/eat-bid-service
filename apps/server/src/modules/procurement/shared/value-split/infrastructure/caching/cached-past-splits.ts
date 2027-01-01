/**
 * @module 책임: 지난 공고의 번호표 값을 공고마다 프로세스 안에서 재사용하는 port 장식자이며, 열쇠와 수명을 소유한다(ADR 0148 결정 9, ADR 0113 결정 3).
 *
 * 답을 정하는 재료 가운데 바뀌는 것은 열쇠에 넣는다: 기초금액, 계정과 그 업체와 사업장 구성, 업체마다의 K2. 이미 개찰한 공고의 번호와 마감 전에 보인 화면 장부의
 * 줄은 더 늘지 않으므로 열쇠에 없다. 업체 구성이 같아도 본 공고가 계정마다 달라 계정을 함께 넣는다.
 * 개찰 사실의 정정과, K2는 그대로인데 목록만 달라진 새 재생 성적은 수명이 지나야 보인다. 예정가격, 투찰 명단, 값 목록이 아직 없어 정하지 못한 답은
 * 보관하지 않아, 채워지는 대로 보인다. 답은 업체마다의 칸과 낙찰 여부뿐이고, 볼 수 있는 업체인지는 부르기 전에 use case가 판정한다.
 */
import { createHash } from "node:crypto";

import { hours, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

import { LongComputation } from "../../../../../../platform/event-loop/long-computation";
import { BoundedLifetimeCache } from "../../../../infrastructure/caching/bounded-lifetime-cache";
import type { PastSplitTarget } from "../../application/past-rounds";
import type { PastSplit, PastSplitQuery, PastSplits } from "../../application/past-splits";

/** 개찰이 끝난 공고의 투찰은 좀처럼 바뀌지 않는다. 수명은 뒤늦은 정정이 보이기까지의 상한이다. */
const ENTRY_LIFETIME: ElapsedMilliseconds = hours(24);

/** 공고 × 계정의 상한이다. 항목 하나는 업체 수만큼의 칸과 낙찰 여부라 수백 바이트다. */
const MAX_ENTRIES = 50_000;

export class CachedPastSplits implements PastSplits {
  readonly #known: BoundedLifetimeCache<Promise<PastSplit>>;

  constructor(private readonly source: PastSplits, clock: Clock, lifetime: ElapsedMilliseconds = ENTRY_LIFETIME, maxEntries: number = MAX_ENTRIES) {
    this.#known = new BoundedLifetimeCache(clock, lifetime, maxEntries);
  }

  async resolve(query: Parameters<PastSplits["resolve"]>[0]): Promise<ReadonlyMap<bigint, PastSplit>> {
    const firms = signatureOf(query);
    // 다른 요청도 이 계산을 기다릴 수 있어 취소 신호 없이 차례만 나눈다.
    const work = new LongComputation();
    // 열쇠를 먼저 다 만든다. 약속을 넣은 뒤에 던지면 그 약속을 기다리는 다른 요청이 끝나지 않는다.
    const wanted = await work.map(query.targets, (target) => ({ target, key: keyOf(target, firms) }));
    let answerWith!: (splits: Promise<ReadonlyMap<bigint, PastSplit>>) => void;
    const computed = new Promise<ReadonlyMap<bigint, PastSplit>>((resolve) => { answerWith = resolve; });
    const missing: PastSplitTarget[] = [];
    const answers: (readonly [bigint, Promise<PastSplit>])[] = [];
    for (const { target, key } of wanted) {
      if (work.due()) await work.turn();
      const known = this.#known.get(key);
      if (known === undefined) missing.push(target);
      // 여러 요청과 서버가 뜬 뒤의 미리 읽기가 같은 공고를 동시에 묻는다. 계산이 끝나기 전에 온 물음도 같은 계산을 기다리게, 없는 것을 본 자리에서
      // 차례를 넘기지 않고 바로 약속을 넣는다.
      answers.push([target.auctionAttemptId, known ?? this.#remember(key, computed.then((splits) => splits.get(target.auctionAttemptId) ?? null))]);
    }
    if (missing.length > 0) answerWith(this.source.resolve({ ...query, targets: missing }));
    return new Map(await work.map(answers, async ([auction, split]) => [auction, await split] as const));
  }

  #remember(key: string, split: Promise<PastSplit>): Promise<PastSplit> {
    this.#known.set(key, split);
    // 실패한 계산을 남기면 수명 동안 같은 실패가 되풀이된다.
    split.then((found) => { if (found === null) this.#known.delete(key); }, () => this.#known.delete(key));
    return split;
  }
}

/** 요청 하나에서 모든 공고에 같은 재료라 한 번만 줄인다. 사업장이 열 곳이면 원문은 수백 자다. */
function signatureOf({ workspaceId, firms, unlinkedNumbers }: Pick<PastSplitQuery, "workspaceId" | "firms" | "unlinkedNumbers">): string {
  const linked = firms.map((firm) => `${firm.supplierPartyId}=${firm.businessNumbers.join("+")}`).sort().join(",");
  const text = `${workspaceId}|${linked}|${[...unlinkedNumbers].sort().join(",")}`;
  return createHash("sha256").update(text).digest("base64url").slice(0, 22);
}

function keyOf(target: PastSplitTarget, firms: string): string {
  const own = [...target.own].map(([party, { cell, won }]) => `${party},${cell},${won ? 1 : 0}`).sort().join(";");
  return `${target.auctionAttemptId}|${target.baseAmount.amount}|${firms}|${own}`;
}
