/**
 * @module 책임: 지역 상세의 학교 표와 낙찰 업체 표 줄을 만든다. 낙찰 업체 줄의 내 사업장 표지는 계정 사업장의 연결 업체로만 단다.
 */
import type {
  AreaOrganizationsV1Response,
  AreaWinnersV1Response
} from '@eatbid/contracts/api/v1/analysis';

import { formatSharePercent } from '@/shared/lib/number-format';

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
  readonly shareText: string;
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
 * 낙찰 업체 줄이다. 낙찰 비율은 이 표의 낙찰 합 대비 몫이라 기초금액 대비 값이 아니다(정수 %, 10% 아래만 소수 하나). 내 사업장은 줄을 빼지
 * 않고 `내 사업장` 표지를 단다 — 다른 업체가 eatbid 고객인지는 응답에 없고 화면도 말하지 않는다.
 */
export function presentWinners(
  response: AreaWinnersV1Response | null,
  mySuppliers: ReadonlyMap<string, string>
): Section<{ readonly kind: 'rows'; readonly rows: readonly WinnerRowView[] }> {
  if (response === null) return { kind: 'unread' };
  const total = response.rows.reduce((sum, row) => sum + row.wonCount, 0);
  return {
    kind: 'rows',
    rows: response.rows.map((row) => {
      const mine = mySuppliers.get(row.supplierPartyId);
      return {
        supplierPartyId: row.supplierPartyId,
        name: row.label ?? mine ?? '업체 이름 없음',
        mine: mine !== undefined,
        wonCount: row.wonCount,
        shareText: total === 0 ? '–' : formatSharePercent(((row.wonCount * 100) / total).toFixed(2))
      };
    })
  };
}
