import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS, maxEligibilityAreaSelection } from "@eatbid/contracts";

import { recentNoticeScope } from "./recent-notice-scope";

const area = (codeValueId: number, code: string) => ({ codeValueId: BigInt(codeValueId), code });
const WHOLE = [area(100, "38000"), area(200, "26000")];
const [first, second] = AUCTION_ITEM_ATOMS;

describe("오늘 넣을 공고의 처음 거름", () => {
  test("넣은 시군구와 그 시도의 전체 제한을 함께 거르고 다른 시도의 전체는 켜지 않는다", () => {
    expect(recentNoticeScope({ areas: [area(1, "38010"), area(2, "38020")], items: [] }, WHOLE).areaIds).toEqual([1n, 2n, 100n]);
  });

  test("시도 전체에 이미 넣은 적이 있으면 한 번만 싣는다", () => {
    expect(recentNoticeScope({ areas: [area(100, "38000")], items: [] }, WHOLE).areaIds).toEqual([100n]);
  });

  test("넣은 기록이 없으면 전국과 모든 품목이다", () => {
    expect(recentNoticeScope({ areas: [], items: [] }, WHOLE)).toEqual({ areaIds: null, items: null });
  });

  test("일부 품목만 넣었으면 그 품목으로 거르고, 모든 품목을 넣었으면 거르지 않는다", () => {
    expect(recentNoticeScope({ areas: [], items: [first, second] }, WHOLE).items).toEqual([first, second]);
    expect(recentNoticeScope({ areas: [], items: [...AUCTION_ITEM_ATOMS] }, WHOLE).items).toBeNull();
  });

  test("지역이 많아도 조회가 받는 수를 넘지 않고 많이 넣은 지역을 남긴다", () => {
    const many = Array.from({ length: maxEligibilityAreaSelection + 5 }, (_, index) => area(1_000 + index, "38010"));
    const { areaIds } = recentNoticeScope({ areas: many, items: [] }, WHOLE);
    expect(areaIds!.length).toBeLessThanOrEqual(maxEligibilityAreaSelection);
    expect(areaIds![0]).toBe(1_000n);
  });
});
