/** @module 책임: 지역 상세의 표·팁·공고 표가 같은 KST 날짜 글(`11.24`)을 쓰도록 날짜 꼴을 한 곳에 둔다. */
import { Temporal } from '@eatbid/domain';

export const KST = 'Asia/Seoul';
export const pad = (n: number) => String(n).padStart(2, '0');

/** 같은 날짜 글이 표·팁·공고 표에서 같게 보이게 한 곳에서 만든다: `11.24`. */
export function dayText(instant: string): string {
  const at = Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
  return `${at.month}.${pad(at.day)}`;
}
