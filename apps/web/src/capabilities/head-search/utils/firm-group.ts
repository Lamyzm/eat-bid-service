/**
 * @module 책임: 머리 찾기 판의 업체 묶음(#1005) — 업체 다섯 줄과 `업체 N곳 모두 보기` 한 줄, 줄마다 갈 업체 상세·업체 찾기 주소 — 를 응답의
 * opt-in `firms`에서 만든다. 업체 찾기 화면으로 가는 길은 이 묶음 하나다(06 §6.4 리뷰 다듬기).
 */
import type { HeadSearchFirmsWire } from '@eatbid/contracts/api/v1/search';

import { formatCount } from '@/shared/lib/number-format';
import { buildFirmRoute, buildFirmSearchRoute } from '@/routing/firm';

import type { SearchGroup } from './search-options';

/**
 * 업체 묶음이다. 응답에 `firms`가 없거나(플래그 꺼짐·옛 server) 이용권이 없거나 맞는 업체가 없으면 묶음째 뺀다. 이름 아래 글은 지난 1년 넣은
 * 공고 수 하나다 — 같은 이름의 업체를 가르는 단서다. 업체 실명이고, 누가 우리 고객인지는 응답에도 줄에도 없다.
 */
export function firmGroup(
  firms: HeadSearchFirmsWire | undefined,
  text: string
): SearchGroup | null {
  if (firms === undefined || firms.state !== 'ready' || firms.rows.length === 0) return null;
  return {
    value: '업체',
    items: [
      ...firms.rows.map((row) => ({
        id: `firm:${row.supplierPartyId}`,
        kind: 'firm' as const,
        label: row.name,
        sub:
          row.recent.auctionCount === 0
            ? null
            : `넣은 공고 ${formatCount(row.recent.auctionCount)}`,
        href: buildFirmRoute({ supplierPartyId: row.supplierPartyId }),
        place: { kind: 'firm' as const, id: row.supplierPartyId, label: row.name, detail: null }
      })),
      {
        id: 'firm:all',
        kind: 'more',
        label: `업체 ${formatCount(firms.totalCount, '곳')} 모두 보기`,
        sub: null,
        href: buildFirmSearchRoute({ q: text })
      }
    ]
  };
}
