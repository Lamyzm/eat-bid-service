/**
 * @module 책임: 머리 검색 port 가운데 무거운 둘 — 기관 이름 목록과 참가제한지역별 회차 수 — 를 프로세스 안에서 재사용하는 장식자이며, 그
 * 재사용의 키·수명·상한을 소유한다(ADR 0113 결정 3).
 *
 * 둘 다 누가 물어도 같은 eaT 공개 사실이고, use case가 세션을 확인한 뒤에 부른다. 열린 공고와 공고번호 찾기는 가볍고(스냅샷 수백 줄,
 * 색인 한 번) 마감 판정이 시각마다 바뀌어 감싸지 않는다.
 */
import { hours, type Clock, type ElapsedMilliseconds, type Temporal } from "@eatbid/domain";

import type {
  AreaAuctionCountQuery,
  BidNumberLookup,
  DirectoryAuctionRecord,
  DirectoryOpenAuctionRecord,
  DirectoryReader,
  OrganizationNameRecord,
} from "../../application/directory-reader";
import { BoundedLifetimeCache } from "./bounded-lifetime-cache";

/**
 * 기관 이름은 수집 회차가 core에 바로 붙이는 관측이라 키에 넣을 발행이 없다. 그래서 수명이 신선도의 상한이다 — 새로 관측된 학교는 많아야
 * 이만큼 늦게 검색에 잡힌다. 기획 §4.3이 "하루 한 번 만든 사본"을 허용하므로 그보다 짧게 둔다. 이름 목록 하나는 1만 줄 남짓이다.
 */
const ORGANIZATION_NAMES_LIFETIME: ElapsedMilliseconds = hours(6);
/**
 * 지역 수는 활성 회차 요약 발행과 창이 키라 발행이 바뀌면 바로 새 키다. 수명은 정정 상한이 아니라 옛 키를 버리는 시한이다 — 닫힌 달만
 * 세므로 발행 안의 답은 바뀌지 않는다.
 */
const AREA_COUNTS_LIFETIME: ElapsedMilliseconds = hours(24);
/** 발행이 바뀌면 옛 키는 다시 쓰이지 않는다. 몇 개만 들고 있으면 된다. */
const AREA_COUNTS_MAX_ENTRIES = 4;
const ORGANIZATION_NAMES_KEY = "all";

export class CachedDirectoryReader implements DirectoryReader {
  // 값이 아니라 약속을 넣는다. 첫 조회가 1초 남짓이라 그동안 들어온 다른 검색이 같은 조회를 다시 보내지 않는다.
  readonly #names: BoundedLifetimeCache<Promise<readonly OrganizationNameRecord[]>>;
  readonly #areaCounts: BoundedLifetimeCache<Promise<ReadonlyMap<bigint, number>>>;

  constructor(private readonly source: DirectoryReader, clock: Clock) {
    this.#names = new BoundedLifetimeCache(clock, ORGANIZATION_NAMES_LIFETIME, 1);
    this.#areaCounts = new BoundedLifetimeCache(clock, AREA_COUNTS_LIFETIME, AREA_COUNTS_MAX_ENTRIES);
  }

  organizationNames(): Promise<readonly OrganizationNameRecord[]> {
    return this.#shared(this.#names, ORGANIZATION_NAMES_KEY, () => this.source.organizationNames());
  }

  openAuctions(asOf: Temporal.Instant): Promise<readonly DirectoryOpenAuctionRecord[]> {
    return this.source.openAuctions(asOf);
  }

  activeRoundSummaryBuildId(): Promise<bigint | null> {
    return this.source.activeRoundSummaryBuildId();
  }

  areaAuctionCounts(query: AreaAuctionCountQuery): Promise<ReadonlyMap<bigint, number>> {
    const key = [
      query.roundSummaryBuildId.toString(10),
      query.openedFrom.toString(),
      query.openedBefore.toString(),
      query.floorRate,
    ].join("|");
    return this.#shared(this.#areaCounts, key, () => this.source.areaAuctionCounts(query));
  }

  auctionsByBidNumber(lookup: BidNumberLookup, limit: number): Promise<readonly DirectoryAuctionRecord[]> {
    return this.source.auctionsByBidNumber(lookup, limit);
  }

  #shared<V>(cache: BoundedLifetimeCache<Promise<V>>, key: string, read: () => Promise<V>): Promise<V> {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const pending = read();
    cache.set(key, pending);
    // 실패를 굳히지 않는다. 굳히면 DB가 돌아온 뒤에도 수명이 다할 때까지 검색이 실패한다.
    pending.catch(() => {
      if (cache.get(key) === pending) cache.delete(key);
    });
    return pending;
  }
}
