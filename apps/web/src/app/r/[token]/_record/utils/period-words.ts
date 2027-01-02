/** @module 책임: 기록의 기간과 비교한 달을 사람이 읽는 글로 바꾼다. 한 해를 꽉 채우면 `2026년`, 아니면 첫 달과 끝 달을 함께 적는다(ADR 0163). */
import type { FirmRecordPeriod } from '@eatbid/contracts/api/v1/firm-records';

import { dateText, monthNumber, monthTitle } from '@/shared/lib/kst-text';

/** `2026년 5~11월`이다. 한 달이면 `2026년 5월`, 해가 바뀌면 `2026년 2월부터 2027년 1월까지`다. */
export function monthSpan(first: string, last: string): string {
  if (first === last) return monthTitle(first);
  if (first.slice(0, 4) !== last.slice(0, 4))
    return `${monthTitle(first)}부터 ${monthTitle(last)}까지`;
  return `${first.slice(0, 4)}년 ${monthNumber(first)}~${monthNumber(last)}월`;
}

/** 기록 제목 앞에 붙는 기간이다. */
export function recordPeriodName({ fromKst, throughKst }: FirmRecordPeriod): string {
  const year = fromKst.slice(0, 4);
  const wholeYear = fromKst === `${year}-01-01` && throughKst === `${year}-12-31`;
  return wholeYear ? `${year}년` : recordMonths({ fromKst, throughKst });
}

/** 기록의 첫 달부터 끝 달까지다. */
export function recordMonths({ fromKst, throughKst }: FirmRecordPeriod): string {
  return monthSpan(fromKst.slice(0, 7), throughKst.slice(0, 7));
}

/** `2026-01-13` → `2026년 1월 13일`. 12달이 해를 넘길 수 있어 해까지 적는다. */
export function fullDateText(day: string): string {
  return `${day.slice(0, 4)}년 ${dateText(day)}`;
}
