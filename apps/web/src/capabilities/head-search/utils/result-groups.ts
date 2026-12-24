/**
 * @module 책임: 서버 찾기 응답과 최근 찾은 것을 판의 묶음으로 만든다 — 묶음 차례, 줄의 이름·아래 글·마감, 줄마다 갈 주소를 정한다.
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { HEAD_SEARCH_GROUP_LIMIT } from '@eatbid/contracts/api/v1/search';
import { Temporal } from '@eatbid/domain';
import { timeText } from '@eatbid/state-words';

import { buildAnalysisRoute } from '@/routing/analysis';
import { buildAuctionRoute } from '@/routing/auction';
import { buildFirmRoute } from '@/routing/firm';
import { buildSchoolRoute } from '@/routing/school';

import { firmGroup } from './firm-group';
import type { RecentPlace } from './recent-place';
import type { SearchGroup, SearchHref, SearchOption } from './search-options';

/** eaT 지역 라벨 `경남/김해시`를 화면 글 `경남 김해시`로 쓴다. */
function areaText(label: string | null): string | null {
  return label === null ? null : label.replaceAll('/', ' ');
}

/** 묶음이 상한까지 찼을 때만 더 있을 수 있다고 적는다. */
function limitNote(count: number): { readonly note?: string } {
  return count < HEAD_SEARCH_GROUP_LIMIT ? {} : { note: `${HEAD_SEARCH_GROUP_LIMIT}곳까지` };
}

/**
 * 공고 한 줄이다. 학교 이름을 먼저 세우고 번호와 공고 이름을 아래에 둔다 — 번호만으로는 고른 것이 맞는지 알 수 없다. 학교를 모르는 공고는 공고
 * 이름이 그 자리를 맡는다. 오늘은 응답의 `asOf`(KST)다 — 화면이 따로 시계를 읽지 않는다.
 */
function auctionOption(
  auction: HeadSearchV1Response['auctions'][number],
  today: Temporal.PlainDate
): SearchOption {
  const number = auction.displayBidNumber;
  const label = auction.organizationName ?? auction.title;
  // 오늘 마감은 시각만으로는 언제인지 헷갈려 `오늘`을 붙인다.
  const closes =
    auction.deadlineAt === null
      ? null
      : Temporal.Instant.from(auction.deadlineAt).toZonedDateTimeISO('Asia/Seoul');
  return {
    id: `auction:${auction.auctionId}`,
    kind: 'auction',
    label,
    sub: auction.organizationName === null ? number : `${number} · ${auction.title}`,
    href: buildAuctionRoute({ auctionId: auction.auctionId }),
    place: { kind: 'auction', id: auction.auctionId, label, detail: number },
    ...(closes === null
      ? {}
      : {
          deadline: {
            text: `${closes.toPlainDate().equals(today) ? '오늘 ' : ''}${timeText(closes, today)} 마감`,
            today: closes.toPlainDate().equals(today)
          }
        })
  };
}

/** 찾기 결과 묶음이다. 순서는 지역 → 학교 → 업체 → 공고다(06 §6.4). 업체 묶음은 응답에 opt-in `firms`가 있을 때만 선다(#1005). 빈 묶음은 뺀다. */
export function resultGroups(response: HeadSearchV1Response, text: string): SearchGroup[] {
  const today = Temporal.Instant.from(response.meta.asOf)
    .toZonedDateTimeISO('Asia/Seoul')
    .toPlainDate();
  const groups: SearchGroup[] = [
    {
      value: '지역',
      ...limitNote(response.areas.length),
      items: response.areas.map((area) => {
        const label = areaText(area.label) ?? area.code;
        return {
          id: `area:${area.codeValueId}`,
          kind: 'area' as const,
          label,
          sub: '참가제한지역',
          href: buildAnalysisRoute({ areaId: area.codeValueId, period: '12m', businessId: null }),
          place: { kind: 'area' as const, id: area.codeValueId, label, detail: null }
        };
      })
    },
    {
      value: '학교',
      ...limitNote(response.organizations.length),
      items: response.organizations.map((organization) => {
        const area = areaText(organization.area?.label ?? null);
        return {
          id: `school:${organization.organizationId}`,
          kind: 'school' as const,
          label: organization.name,
          sub: area,
          href: buildSchoolRoute({ organizationId: organization.organizationId }),
          place: {
            kind: 'school' as const,
            id: organization.organizationId,
            label: organization.name,
            detail: area
          }
        };
      })
    },
    ...[firmGroup(response.firms, text)].filter((group) => group !== null),
    {
      value: '지금 넣을 수 있는 공고',
      items: response.auctions.map((auction) => auctionOption(auction, today))
    }
  ];
  return groups.filter((group) => group.items.length > 0);
}

const PLACE_NAME: Record<RecentPlace['kind'], string> = {
  school: '학교',
  firm: '업체',
  area: '지역',
  auction: '공고'
};

function placeHref({ kind, id }: RecentPlace): SearchHref {
  switch (kind) {
    case 'school':
      return buildSchoolRoute({ organizationId: id });
    case 'firm':
      return buildFirmRoute({ supplierPartyId: id });
    case 'area':
      return buildAnalysisRoute({ areaId: id, period: '12m', businessId: null });
    case 'auction':
      return buildAuctionRoute({ auctionId: id });
  }
}

/** 최근 찾은 것 묶음이다. 업체 화면이 닫힌 배포(`firms`가 거짓)에서는 업체를 뺀다 — 열리지 않는 화면으로 데려가지 않는다. */
export function recentGroup(
  places: readonly RecentPlace[],
  firms: boolean,
  limit?: number
): SearchGroup | null {
  const items = places
    .filter((place) => firms || place.kind !== 'firm')
    .slice(0, limit)
    .map((place) => ({
      id: `recent:${place.kind}:${place.id}`,
      kind: place.kind,
      label: place.label,
      sub:
        place.detail === null
          ? PLACE_NAME[place.kind]
          : `${PLACE_NAME[place.kind]} · ${place.detail}`,
      href: placeHref(place),
      place
    }));
  return items.length === 0 ? null : { value: '최근 찾은 것', items };
}
