import { describe, expect, test } from "bun:test";

import { AREA_VALUE_LIST, NoticePools, type AreaNotice, type ListArea } from "./area-value-list";

const { minimumNotices, maximumNotices } = AREA_VALUE_LIST;
const GIMPO: ListArea = { areaId: 11n, sidoId: 10n };
const PAJU: ListArea = { areaId: 12n, sidoId: 10n };
const SEJONG: ListArea = { areaId: 21n, sidoId: 20n };

let next = 1n;
function notices(count: number, area: ListArea | null): AreaNotice[] {
  return Array.from({ length: count }, () => ({ auctionAttemptId: next++, area }));
}

describe("공고가 쓸 지난 공고 묶음", () => {
  test("그 지역의 공고가 넉넉하면 그 지역만 쓴다", () => {
    const own = notices(minimumNotices, GIMPO);
    const pool = new NoticePools([...own, ...notices(5, PAJU)]).poolFor(GIMPO);
    expect(pool.key).toBe("area:11");
    expect(pool.auctionAttemptIds).toEqual(own.map((notice) => notice.auctionAttemptId));
  });

  test("그 지역의 공고가 모자라면 시도로 넓히고, 같은 시도의 모자란 지역은 같은 묶음을 쓴다", () => {
    const pools = new NoticePools([...notices(minimumNotices - 1, GIMPO), ...notices(1, PAJU), ...notices(3, SEJONG)]);
    expect(pools.poolFor(GIMPO).key).toBe("sido:10");
    expect(pools.poolFor(PAJU)).toEqual(pools.poolFor(GIMPO));
    expect(pools.poolFor(GIMPO).auctionAttemptIds).toHaveLength(minimumNotices);
  });

  test("시도도 모자라거나 지역을 모르면 전국을 쓴다", () => {
    const pools = new NoticePools([...notices(minimumNotices, GIMPO), ...notices(3, SEJONG), ...notices(4, null)]);
    expect(pools.poolFor(SEJONG).key).toBe("nation");
    expect(pools.poolFor(null).auctionAttemptIds).toHaveLength(minimumNotices + 7);
    expect(pools.poolFor({ areaId: 999n, sidoId: 990n }).key).toBe("nation");
  });

  test("묶음이 크면 석 달에 걸쳐 고르게 솎고, 물을 때마다 같은 공고를 남긴다", () => {
    const own = notices(maximumNotices * 2, GIMPO);
    const pools = new NoticePools([...own].reverse());
    const ids = pools.poolFor(GIMPO).auctionAttemptIds;
    expect(ids).toHaveLength(maximumNotices);
    expect(new Set(ids).size).toBe(maximumNotices);
    expect(ids).toEqual(own.filter((_, index) => index % 2 === 0).map((notice) => notice.auctionAttemptId));
    expect(pools.poolFor(GIMPO).auctionAttemptIds).toEqual(ids);
  });

  test("지역은 공고가 많은 순서로 센다", () => {
    expect(new NoticePools([...notices(1, SEJONG), ...notices(3, PAJU), ...notices(2, null)]).areas).toEqual([PAJU, SEJONG]);
  });
});
