/**
 * @module 책임: 공고 지도 첫 읽기(칸 지도·내 지역 사업장 수·내 지역 낙찰 소식 첫 쪽)를 주입받아 함께 실행하고, 권한 없음·조회 실패·사업장 없음·
 * 화면을 상태 하나로 모은다. 읽은 응답은 그대로 실어 화면이 같은 query key로 브라우저 캐시에 넘긴다.
 */
import type { AreaTileMapV1Response } from '@eatbid/contracts/api/v1/analysis';
import type { MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyAreaAwardsRead, MyAreasOverviewRead } from '@/api/account/server';

export type NoticeMapPageView =
  | {
      readonly kind: 'ready';
      readonly tileMap: AreaTileMapV1Response;
      /** 내 지역 id → 그 지역을 넣는 내 사업장 수다. 화면(client)으로 넘기므로 Map이 아니라 평범한 객체다. */
      readonly mine: Readonly<Record<string, number>>;
      readonly awards: MyAreaAwardsV1Response;
    }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

export interface NoticeMapDependencies {
  readonly readTileMap: () => Promise<AreaTileMapV1Response>;
  readonly readMyAreas: () => Promise<MyAreasOverviewRead>;
  readonly readAwards: () => Promise<MyAreaAwardsRead>;
}

/**
 * 셋을 함께 읽는다. 내 지역 사업장 수를 못 읽어도 지도와 소식 줄은 그릴 수 있으므로 그 실패는 빈 표시로 낮춘다 — 내 지역 테두리만 빠진다.
 * 칸 지도나 소식 줄을 못 읽은 것은 화면의 1차 질문을 답할 수 없어 실패다.
 */
export async function loadNoticeMap(
  dependencies: NoticeMapDependencies
): Promise<NoticeMapPageView> {
  try {
    const myAreas = dependencies
      .readMyAreas()
      .catch((): MyAreasOverviewRead => ({ kind: 'forbidden' }));
    const [tileMap, awards] = await Promise.all([
      dependencies.readTileMap(),
      dependencies.readAwards()
    ]);
    if (awards.kind === 'forbidden') return { kind: 'forbidden' };
    if (awards.response.businesses.length === 0) return { kind: 'no-business' };
    const overview = await myAreas;
    const mine: Record<string, number> = {};
    if (overview.kind === 'overview')
      for (const row of overview.response.areas)
        mine[row.reference.area.codeValueId] = row.businessIds.length;
    return { kind: 'ready', tileMap, mine, awards: awards.response };
  } catch {
    return { kind: 'failed' };
  }
}
