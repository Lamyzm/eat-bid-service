/**
 * @module 책임: 서버 찾기 응답과 최근 찾은 것을 판의 묶음으로 만든다 — 묶음 차례와 줄의 이름·아래 글·마감을 정한다. 갈 주소는 `search-kinds`가 정한다.
 */
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';
import { HEAD_SEARCH_GROUP_LIMIT } from '@eatbid/contracts/api/v1/search';
import { Temporal } from '@eatbid/domain';
import { timeText } from '@eatbid/state-words';

import { firmGroup } from './firm-group';
import type { RecentPlace } from './recent-place';
import { openPlaceKinds, PLACES, type PlaceKind } from './search-kinds';
import { placeOption, type SearchGroup, type SearchOption } from './search-options';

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
    ...placeOption(
      { kind: 'auction', id: auction.auctionId, label, detail: number },
      auction.organizationName === null ? number : `${number} · ${auction.title}`
    ),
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
  // 적은 차례가 화면의 차례다. 탭의 차례(`PLACES`)와 다르다.
  const groups: Record<PlaceKind, SearchGroup | null> = {
    area: {
      value: PLACES.area.name,
      ...limitNote(response.areas.length),
      items: response.areas.map(({ codeValueId, code, label }) =>
        placeOption(
          { kind: 'area', id: codeValueId, label: areaText(label) ?? code, detail: null },
          '참가제한지역'
        )
      )
    },
    school: {
      value: PLACES.school.name,
      ...limitNote(response.organizations.length),
      items: response.organizations.map(({ organizationId, name, area }) => {
        const detail = areaText(area?.label ?? null);
        return placeOption({ kind: 'school', id: organizationId, label: name, detail }, detail);
      })
    },
    firm: firmGroup(response.firms, text),
    auction: {
      value: '지금 넣을 수 있는 공고',
      items: response.auctions.map((auction) => auctionOption(auction, today))
    }
  };
  return Object.values(groups).filter(
    (group): group is SearchGroup => group !== null && group.items.length > 0
  );
}

/** 최근 찾은 것 묶음이다. 업체 화면이 닫힌 배포(`firms`가 거짓)에서는 업체를 뺀다 — 열리지 않는 화면으로 데려가지 않는다. */
export function recentGroup(
  places: readonly RecentPlace[],
  firms: boolean,
  limit?: number
): SearchGroup | null {
  const open = openPlaceKinds(firms);
  const items = places
    .filter((place) => open.includes(place.kind))
    .slice(0, limit)
    .map((place) => {
      const { name } = PLACES[place.kind];
      return {
        ...placeOption(place, place.detail === null ? name : `${name} · ${place.detail}`),
        id: `recent:${place.kind}:${place.id}`
      };
    });
  return items.length === 0 ? null : { value: '최근 찾은 것', items };
}
