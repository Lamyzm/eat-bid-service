/**
 * @module 책임: 결과 `내 지역 다른 공고`의 첫 읽기(고른 사업장의 지난 30일 낙찰 첫 쪽·등록 사업장)를 주입받아 실행하고, 권한 없음·조회
 * 실패·사업장 없음·목록을 화면 상태 하나로 모은다. 읽은 응답은 그대로 실어 화면이 같은 query key로 브라우저 캐시에 넘긴다.
 */
import type { MyAreaAwardsV1Response, MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyAreaAwardsRead } from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';

export type AreaAwardsPageView =
  | {
      readonly kind: 'ready';
      readonly awards: MyAreaAwardsV1Response;
      readonly businesses: MyBusinessesV1Response | null;
    }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

export interface AreaAwardsDependencies {
  readonly businessIds: readonly string[];
  readonly q: string | null;
  readonly readAwards: (
    businessIds: readonly string[],
    q: string | null
  ) => Promise<MyAreaAwardsRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
}

export async function loadAreaAwards(
  dependencies: AreaAwardsDependencies
): Promise<AreaAwardsPageView> {
  try {
    const businesses = dependencies
      .readBusinesses()
      .catch((): MyBusinessesRead => ({ kind: 'unread' }));
    const read = await dependencies.readAwards(dependencies.businessIds, dependencies.q);
    if (read.kind === 'forbidden') return { kind: 'forbidden' };
    const listed = await businesses;
    if (listed.kind === 'businesses' && listed.response.businesses.length === 0)
      return { kind: 'no-business' };
    if (read.response.businesses.length === 0) return { kind: 'no-business' };
    return {
      kind: 'ready',
      awards: read.response,
      businesses: listed.kind === 'businesses' ? listed.response : null
    };
  } catch {
    return { kind: 'failed' };
  }
}
