/** @module 책임: 카드에 적는 공고의 사실(품목, 마감과 개찰 시각, 기초금액, 하한율, 참가 제한 지역)을 차례대로 글로 옮긴다. */
import type { OpenAuction } from '@/api/auctions';

import { momentText } from '@/app/(workspace)/work/_utils/day-text';
import {
  areaNames,
  floorRateText,
  itemsOf,
  UNKNOWN,
  wonDigits
} from '@/app/(workspace)/work/_utils/present-notices';

const AREAS_SHOWN = 6;
const ENTERED_SHOWN = 10;

/** 아직 넣지 않은 사업장을 견줄 수 있게 이름을 모두 적는다. 아주 많을 때만 줄인다. */
export function enteredNames(names: readonly string[]): string {
  const rest = names.length - ENTERED_SHOWN;
  return `${names.slice(0, ENTERED_SHOWN).join(', ')}${rest > 0 ? ` 외 ${rest}곳` : ''}`;
}

export function noticeFacts(notice: OpenAuction, today: string): readonly string[] {
  const areas = areaNames(notice);
  const won = wonDigits(notice);
  const at = (instant: string | null | undefined, name: string) =>
    instant === null || instant === undefined
      ? `${name} 시각 ${UNKNOWN}`
      : `${momentText(instant, today)} ${name}`;
  return [
    itemsOf(notice) ?? notice.title ?? '품목 미표시',
    at(notice.closesAt, '마감'),
    at(notice.opensAt, '개찰'),
    `기초금액 ${won === null ? UNKNOWN : `${won}원`}`,
    `하한율 ${floorRateText(notice)}`,
    areas === null || areas.length === 0
      ? `참가제한지역 ${UNKNOWN}`
      : `${areas.slice(0, AREAS_SHOWN).join(', ')}${areas.length > AREAS_SHOWN ? ` 외 ${areas.length - AREAS_SHOWN}곳` : ''}`
  ];
}
