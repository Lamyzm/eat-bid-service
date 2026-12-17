/**
 * @module 책임: 지역 상세의 학교 표와 낙찰 업체 표 줄을 만든다. 낙찰 업체 줄의 내 사업장 표지는 계정 사업장의 연결 업체로만 단다.
 */
import type {
  AreaOrganizationsV1Response,
  AreaWinnersV1Response
} from '@eatbid/contracts/api/v1/analysis';

import { dayText } from './area-dates';
import type { Section } from './present-area';

export interface SchoolRowView {
  readonly organizationId: string;
  readonly name: string;
  readonly auctionCount: number;
  readonly awardedCount: number;
  readonly lastText: string;
  readonly openCount: number;
}

export interface WinnerRowView {
  readonly supplierPartyId: string;
  readonly name: string;
  readonly mine: boolean;
  readonly wonCount: number;
  /** 이 지역에서 마지막으로 딴 날 `11.20`이다. */
  readonly lastText: string;
}

export function presentSchools(
  response: AreaOrganizationsV1Response | null
): Section<{ readonly kind: 'rows'; readonly rows: readonly SchoolRowView[] }> {
  if (response === null) return { kind: 'unread' };
  return {
    kind: 'rows',
    rows: response.rows.map((row) => ({
      organizationId: row.organizationId,
      name: row.label ?? '학교 이름 없음',
      auctionCount: row.auctionCount,
      awardedCount: row.awardedCount,
      lastText: dayText(row.lastOpenedAt),
      openCount: row.openCount
    }))
  };
}

/**
 * 낙찰 업체 줄이다(낙찰 많은 순). 업체 사이 낙찰 몫은 두지 않는다 — `낙찰 비율`은 화면 글 사전에서 하한 위 공고 중 딴 비율이다. 내 사업장은 줄을 빼지
 * 않고 `내 사업장` 표지를 단다 — 다른 업체가 eatbid 고객인지는 응답에 없고 화면도 말하지 않는다.
 */
export function presentWinners(
  response: AreaWinnersV1Response | null,
  mySuppliers: ReadonlyMap<string, string>
): Section<{ readonly kind: 'rows'; readonly rows: readonly WinnerRowView[] }> {
  if (response === null) return { kind: 'unread' };
  return {
    kind: 'rows',
    rows: response.rows.map((row) => {
      const mine = mySuppliers.get(row.supplierPartyId);
      return {
        supplierPartyId: row.supplierPartyId,
        name: row.label ?? mine ?? '업체 이름 없음',
        mine: mine !== undefined,
        wonCount: row.wonCount,
        lastText: dayText(row.lastWonAt)
      };
    })
  };
}
