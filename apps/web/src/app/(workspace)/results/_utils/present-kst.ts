/**
 * @module 책임: 결과 두 탭이 함께 쓰는 KST 시각 글 — 개찰 날(`2026-11-24`)·개찰 시각(`10:20`)·개찰일 묶음 머리(`오늘 11-24 (화)`) — 을
 * 서버가 준 instant에서 만든다. 브라우저 시간대를 쓰지 않는다.
 */
import { Temporal } from '@eatbid/domain';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export function kstDay(instant: string): string {
  return Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString();
}

export function kstTime(instant: string): string {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

/** 개찰일 묶음 머리 `11-24 (화)`, 오늘이면 앞에 `오늘`. */
export function dayTitle(day: string, today: string): string {
  const date = Temporal.PlainDate.from(day);
  const text = `${day.slice(5)} (${WEEKDAYS[date.dayOfWeek - 1]})`;
  return day === today ? `오늘 ${text}` : text;
}
