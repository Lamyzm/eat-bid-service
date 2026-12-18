/**
 * @module 책임: 학교 머리·요약 응답을 머리(학교 이름·대표 참가제한지역·지도 찾기 주소)와 참가제한지역 목록으로 옮긴다. 머리 사실 넷은 지난
 * 공고 조건을 따라야 해서 브라우저가 장부 줄에서 센다(`_past/utils/heading-facts`).
 */
import type { OrganizationProfileV1Response } from '@eatbid/contracts/api/v1/organizations';

import { NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';

import type { AreasView, SchoolHeading } from './school-view';

type Area = OrganizationProfileV1Response['eligibilityAreas'][number]['area'];

/** 지역 이름이다. eaT 코드 서비스 라벨을 관측하지 못했으면 원천 코드를 그대로 보인다(이름을 지어내지 않는다). */
function areaName(area: Area): string {
  return area.label ?? `지역 코드 ${area.code}`;
}

/** 머리·요약을 못 읽었으면(`profile` null) 장부에서 본 학교 이름과 지도 찾기만 둔다. */
export function presentHeading(
  profile: OrganizationProfileV1Response | null,
  ledgerName: string | null
): SchoolHeading {
  const name =
    profile === null
      ? (ledgerName ?? '학교')
      : (profile.organization.name ?? ledgerName ?? '이름 없는 기관');
  const first = profile?.eligibilityAreas[0];
  return {
    name,
    areaText: first === undefined ? null : areaName(first.area),
    // 기관 주소를 아직 받지 않아(profile 계약) 학교 이름으로 지도를 찾는다. 같은 이름 학교가 흔해 시군구 제한이면 그 지명을 앞에 붙여
    // 좁힌다 — 검색어일 뿐 위치를 단정하지 않는다. 시도 전체 제한은 좁히지 못해 붙이지 않는다.
    mapHref: `${NAVER_MAP_SEARCH_BASE}${encodeURIComponent(
      first?.area.label?.includes('/') === true
        ? `${first.area.label.replace('/', ' ')} ${name}`
        : name
    )}`
  };
}

export function presentAreas(profile: OrganizationProfileV1Response | null): AreasView {
  if (profile === null) return { kind: 'failed' };
  return {
    kind: 'areas',
    lines: profile.eligibilityAreas.map((entry) => ({
      key: entry.area.codeValueId,
      name: areaName(entry.area),
      auctionCount: entry.auctionCount
    }))
  };
}
