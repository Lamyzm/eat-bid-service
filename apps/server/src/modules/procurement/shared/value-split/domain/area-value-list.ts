/**
 * @module 책임: 공고 하나가 어느 지난 공고 묶음(지역, 시도, 전국)의 목록을 쓰는지와, 묶음이 클 때 공고를 솎는 규칙을 소유한다(ADR 0147, #1434).
 * 지역 코드의 자릿수와 묶음을 읽는 SQL은 모른다.
 */
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";

export const AREA_VALUE_LIST = {
  /** 목록을 만드는 규칙의 판이다. 창, 묶음, 고르는 식을 바꾸면 올린다. */
  version: "area-list-1",
  /** 이보다 적은 묶음으로는 목록을 만들지 않고 더 넓은 묶음으로 간다. 이번 달 맞춤이 요구하는 최소 공고 수와 같다. */
  minimumNotices: MARKET_POSITION_PICK.minimumRounds,
  /** 이보다 큰 묶음은 고르게 솎는다. 전국 석 달은 3만 건이라 투찰까지 읽으면 10초 가까이 걸린다. */
  maximumNotices: 3000,
  /** 목록의 길이다. 지난 공고에서 필요했던 길이보다 넉넉하다. 다 쓰면 `planNoticeSplit`이 틈에서 고른다. */
  length: 40,
} as const;

/** 공고의 참가제한지역이다. 여럿이면 코드가 가장 앞선 하나다. `sidoId`는 그 지역이 든 시도 `전체` 코드다. */
export interface ListArea {
  readonly areaId: bigint;
  readonly sidoId: bigint;
}

/** 창 안에서 개찰한 공고 하나다. 제한지역을 관측하지 못했으면 `area`가 null이다. */
export interface AreaNotice {
  readonly auctionAttemptId: bigint;
  readonly area: ListArea | null;
}

export interface NoticePool {
  /** 같은 묶음이면 같은 글자다. 목록을 한 번만 만들려고 쓰는 열쇠다. */
  readonly key: string;
  readonly auctionAttemptIds: readonly bigint[];
}

/** 석 달 치 공고를 지역과 시도로 묶어 두고, 공고마다 쓸 묶음을 고른다. */
export class NoticePools {
  readonly #byArea = new Map<bigint, bigint[]>();
  readonly #bySido = new Map<bigint, bigint[]>();
  readonly #nation: bigint[] = [];
  readonly #areas = new Map<bigint, ListArea>();

  constructor(notices: readonly AreaNotice[]) {
    for (const { auctionAttemptId, area } of notices) {
      this.#nation.push(auctionAttemptId);
      if (area === null) continue;
      this.#areas.set(area.areaId, area);
      push(this.#byArea, area.areaId, auctionAttemptId);
      push(this.#bySido, area.sidoId, auctionAttemptId);
    }
  }

  /** 그 지역의 공고가 모자라면 시도, 시도도 모자라거나 지역을 모르면 전국이다. */
  poolFor(area: ListArea | null): NoticePool {
    const own = area === null ? undefined : this.#byArea.get(area.areaId);
    if (area !== null && own !== undefined && own.length >= AREA_VALUE_LIST.minimumNotices) return { key: `area:${area.areaId}`, auctionAttemptIds: thinned(own) };
    const sido = area === null ? undefined : this.#bySido.get(area.sidoId);
    if (area !== null && sido !== undefined && sido.length >= AREA_VALUE_LIST.minimumNotices) return { key: `sido:${area.sidoId}`, auctionAttemptIds: thinned(sido) };
    return { key: "nation", auctionAttemptIds: thinned(this.#nation) };
  }

  /** 석 달 안에 공고가 있던 지역 전부다. 공고가 많은 지역부터다. */
  get areas(): readonly ListArea[] {
    const sizeOf = (area: ListArea) => this.#byArea.get(area.areaId)!.length;
    return [...this.#areas.values()].sort((left, right) => sizeOf(right) - sizeOf(left) || (left.areaId < right.areaId ? -1 : 1));
  }
}

function push(groups: Map<bigint, bigint[]>, key: bigint, auctionAttemptId: bigint): void {
  const known = groups.get(key);
  if (known === undefined) groups.set(key, [auctionAttemptId]);
  else known.push(auctionAttemptId);
}

/** 공고 번호 순으로 같은 간격마다 하나씩 남긴다. 앞이나 뒤를 자르면 석 달 가운데 한쪽만 남는다. */
function thinned(ids: readonly bigint[]): readonly bigint[] {
  const { maximumNotices } = AREA_VALUE_LIST;
  if (ids.length <= maximumNotices) return ids;
  const sorted = [...ids].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return Array.from({ length: maximumNotices }, (_, index) => sorted[Math.floor((index * sorted.length) / maximumNotices)]!);
}
