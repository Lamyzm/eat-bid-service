/**
 * @module 책임: 운영 화면 여럿(할 일·고객·업체·연락 기록·함께 넣은 고객)이 같은 꼴로 쓰는 날짜·시각·사업자번호 글을 소유한다.
 *
 * 한 화면에서 `12-09`로 보인 날이 다른 화면에서 `2026-12-09`로 보이면 같은 날로 읽히지 않는다. 그래서 꼴을 여기 하나에 둔다(admin-area §3).
 */
import { Temporal } from '@eatbid/domain';

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** 올해가 아니면 연도를 붙인다(admin-area §3 이용권 기간). */
export function dateText(date: Temporal.PlainDate, today: Temporal.PlainDate): string {
  const day = `${twoDigits(date.month)}-${twoDigits(date.day)}`;
  return date.year === today.year ? day : `${date.year}-${day}`;
}

/** 변경 이력의 `12-09 19:51`이다. */
export function momentText(instant: string, today: Temporal.PlainDate): string {
  const zoned = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  return `${dateText(zoned.toPlainDate(), today)} ${twoDigits(zoned.hour)}:${twoDigits(zoned.minute)}`;
}

/** `1248100998` → `124-81-00998`. 형식이 다르면 그대로 둔다. */
export function businessNumberText(number: string): string {
  const digits = number.replaceAll('-', '');
  return /^\d{10}$/u.test(digits)
    ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    : number;
}
