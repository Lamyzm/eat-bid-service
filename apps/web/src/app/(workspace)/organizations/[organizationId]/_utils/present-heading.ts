/**
 * @module 책임: 학교 머리·요약 응답을 머리(학교 이름·대표 참가제한지역·지난 1년 공고 수·보통 참여·보통 기초금액)와 참가제한지역 목록으로
 * 옮긴다. 가운데 값은 서버가 센 값을 그대로 쓴다 — web에서 다시 구하지 않는다(06 §6.2).
 */
import type { OrganizationProfileV1Response } from '@eatbid/contracts/api/v1/organizations';

import { formatCount, formatWon } from '@/shared/lib/number-format';
import type { FactItem } from '@/shared/ui/fact-list';

import type { AreasView, SchoolHeading } from './school-view';

type Area = OrganizationProfileV1Response['eligibilityAreas'][number]['area'];

/** 지역 이름이다. eaT 코드 서비스 라벨을 관측하지 못했으면 원천 코드를 그대로 보인다(이름을 지어내지 않는다). */
function areaName(area: Area): string {
  return area.label ?? `지역 코드 ${area.code}`;
}

function facts(summary: OrganizationProfileV1Response['summary']): readonly FactItem[] {
  const participants = summary.participants.median;
  const base = summary.baseAmount.median;
  return [
    { term: '지난 1년 공고', detail: formatCount(summary.auctionCount) },
    {
      term: '보통 참여',
      detail: participants === null ? '–' : formatCount(participants, '곳')
    },
    {
      term: '보통 기초금액',
      detail: base === null ? '–' : formatWon(base.amount.split('.')[0] ?? '0')
    }
  ];
}

/** 머리·요약을 못 읽었으면(`profile` null) 장부에서 본 학교 이름만 둔다. */
export function presentHeading(
  profile: OrganizationProfileV1Response | null,
  ledgerName: string | null
): SchoolHeading {
  if (profile === null) return { name: ledgerName ?? '학교', areaText: null, facts: [] };
  const first = profile.eligibilityAreas[0];
  return {
    name: profile.organization.name ?? ledgerName ?? '이름 없는 기관',
    areaText: first === undefined ? null : areaName(first.area),
    facts: facts(profile.summary)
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
