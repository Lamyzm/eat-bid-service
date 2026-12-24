/**
 * @module 책임: 머리 찾기로 찾을 수 있는 종류의 표를 소유한다(#1326). 이름·그림·칠 말의 예·탭·주소가 이 표 하나에서 나오고, 칸의 글·찾는 법·탭·
 * 최근 찾은 것이 함께 따른다. 종류를 더하려면 여기 한 줄과 `result-groups`의 응답 읽기 한 줄을 더한다 — 빠뜨리면 typecheck가 막는다.
 * 폭이 좁은 머리 칸의 글(`closedFieldText`)만 따로 적는다.
 */
import type { Route } from 'next';

import { buildAnalysisRoute, type AnalysisRoute } from '@/routing/analysis';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { buildFirmRoute, type FirmRoute, type FirmSearchRoute } from '@/routing/firm';
import type { ResultsRoute } from '@/routing/results';
import { buildSchoolRoute, type SchoolRoute } from '@/routing/school';
import { withJosa } from '@/shared/lib/josa';
import type { Icons } from '@/shared/ui/icons';

/** 줄이 갈 주소다. 메뉴는 화면 주소, 찾기 결과는 routing builder가 만든 값 붙은 주소다. */
export type SearchHref =
  | Route
  | AnalysisRoute
  | SchoolRoute
  | AuctionRoute
  | ResultsRoute
  | FirmRoute
  | FirmSearchRoute;

interface PlaceRow {
  readonly name: string;
  readonly icon: keyof typeof Icons;
  /** 이름으로 찾는 종류다. 결과를 이 종류로 좁히는 탭이 선다. 공고는 번호로만 찾아 탭이 늘 비거나 `전체`와 같다. */
  readonly byName: boolean;
  /** 칸에 무엇을 치는지다(칸의 글과 찾는 법). */
  readonly typed: string;
  readonly sample: string;
  readonly href: (id: string) => SearchHref;
}

/** 차례는 탭·칸의 글·찾는 법의 차례다. */
export const PLACES = {
  school: {
    name: '학교',
    icon: 'school',
    byName: true,
    typed: '학교',
    sample: '가온중',
    href: (id) => buildSchoolRoute({ organizationId: id })
  },
  firm: {
    name: '업체',
    icon: 'store',
    byName: true,
    typed: '업체',
    sample: '가나푸드',
    href: (id) => buildFirmRoute({ supplierPartyId: id })
  },
  area: {
    name: '지역',
    icon: 'mapPin',
    byName: true,
    typed: '지역',
    sample: '경남 김해',
    href: (id) => buildAnalysisRoute({ areaId: id, period: '12m', businessId: null })
  },
  auction: {
    name: '공고',
    icon: 'post',
    byName: false,
    typed: '공고번호',
    sample: '123456',
    href: (id) => buildAuctionRoute({ auctionId: id })
  }
} as const satisfies Record<string, PlaceRow>;

export type PlaceKind = keyof typeof PLACES;

export const placeKinds = Object.keys(PLACES) as readonly PlaceKind[];

/** 지금 배포에서 찾을 수 있는 종류다. 업체는 업체 화면 플래그가 켜졌을 때만 든다(#1005, ADR 0099 결정 7). */
export function openPlaceKinds(firms: boolean): readonly PlaceKind[] {
  return placeKinds.filter((kind) => firms || kind !== 'firm');
}

/** 판 안 칸의 이름이자 안내 글이다. */
export function searchPlaceholder(firms: boolean): string {
  return `${openPlaceKinds(firms)
    .map((kind) => PLACES[kind].typed)
    .join('·')} 찾기`;
}

/** 위 머리의 닫힌 칸에 적는 글이다. 폭 200에 드는 만큼만 적으므로 표에서 짓지 않는다. */
export function closedFieldText(firms: boolean): string {
  return firms ? '학교·업체·공고번호 찾기' : '학교·지역·공고번호 찾기';
}

export function oneCharTip(firms: boolean): string {
  const names = openPlaceKinds(firms)
    .filter((kind) => PLACES[kind].byName)
    .map((kind) => PLACES[kind].name);
  return `${withJosa(names.join('·'), '은/는')} 두 글자부터 찾아요.`;
}
