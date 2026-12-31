/**
 * @module 책임: 상태 글에 끼우는 사실(날짜·시각·사업자번호·목적격 조사)을 화면 표기로 바꾸는 규칙을 소유한다. 표기 규칙의 권위는
 * `docs/product/ui-words.md` "한 대상 한 이름" 표다.
 */
import type { PercentagePoints, Temporal } from "@eatbid/domain";

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * 고객 칩의 날짜. 올해면 `12-15`, 다른 해면 `2027-03-08`이다(ui-words 이용권 기간 줄). 기준 날을 인자로 받는 까닭: 사전은 시계를
 * 모르고, 화면이 주입된 Clock에서 오늘을 꺼낸다(AGENTS 15).
 */
export function dayText(day: Temporal.PlainDate, today: Temporal.PlainDate): string {
  const monthDay = `${pad(day.month)}-${pad(day.day)}`;
  return day.year === today.year ? monthDay : `${day.year}-${monthDay}`;
}

/** 운영 화면의 날짜는 늘 연도까지 쓴다(ui-words: 만료일 `2027-03-08`). */
export function fullDayText(day: Temporal.PlainDate): string {
  return `${day.year}-${pad(day.month)}-${pad(day.day)}`;
}

/** 시각은 그 시각이 가진 시간대로 읽는다. 오늘이면 `06:10`, 아니면 `12-10 06:10`이다. */
export function timeText(at: Temporal.ZonedDateTime, today: Temporal.PlainDate): string {
  const clock = `${pad(at.hour)}:${pad(at.minute)}`;
  const day = at.toPlainDate();
  return day.equals(today) ? clock : `${dayText(day, today)} ${clock}`;
}

/** 두 시각 사이의 내림한 분이다. 반올림하면 29.6분이 30분 문턱과 같아 보인다. 거꾸로 온 시각은 0분으로 둔다. */
export function minutesBetween(from: Temporal.Instant, to: Temporal.Instant): number {
  return Math.max(0, Math.floor(to.since(from).total({ unit: "minutes" })));
}

/**
 * 마감까지의 길이다. 하루 넘으면 `N일 N시간`, 한 시간 넘으면 `N시간 N분`, 그 아래는 `N분`이다. 분 아래는 버린다 — 올리면 마감 직전에 실제보다 시간이
 * 남은 것처럼 읽힌다. 지난 마감은 `0분`으로 멈추고, 마감했다는 표시는 화면이 정한다. 앞에 `마감까지`를 쓰는 자리는 이것을, 아니면 `timeLeftText`를 쓴다.
 */
export function durationText(left: Temporal.Duration): string {
  const total = Math.max(0, Math.floor(left.total({ unit: "minutes" })));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  if (days > 0) return `${days}일 ${hours}시간`;
  return hours > 0 ? `${hours}시간 ${minutes}분` : `${minutes}분`;
}

/** `18분 남음`이다. */
export function timeLeftText(left: Temporal.Duration): string {
  return `${durationText(left)} 남음`;
}

/** 늘어나는 경과를 `52분`·`2시간`으로 쓴다. 한 시간부터는 시간으로 내림한다 — 머리의 `마지막 수집 2시간 전`과 단위를 맞춘다. */
export function elapsedText(minutes: number): string {
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간`;
}

/** 열 자리 사업자번호를 `123-45-67890`으로 쓴다. 정규화되지 않은 값은 받은 그대로 둔다 — 사전이 번호를 고치지 않는다. */
export function businessNumberText(digits: string): string {
  return /^[0-9]{10}$/u.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : digits;
}

/** 퍼센트 값의 소수 끝 0을 뗀다(`88.000` → `88`, `87.745` 그대로). 문자열에서 자르므로 숫자로 바꾸며 잃는 자리가 없다. */
export function percentText(value: PercentagePoints): string {
  return value.includes(".") ? value.replace(/\.?0+$/u, "") : value;
}

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;
const FINAL_CONSONANTS = 28;

/**
 * `{무엇}을 불러오지 못했어요`의 조사. 마지막 글자가 한글이면 받침으로 고르고, 아니면 `을(를)`로 둔다 — 영문·숫자의 읽는 법을
 * 짐작해 틀리는 것보다 둘 다 보이는 편이 낫다.
 */
export function objectParticle(word: string): string {
  const last = word.trimEnd().codePointAt(word.trimEnd().length - 1);
  if (last === undefined || last < HANGUL_FIRST || last > HANGUL_LAST) return "을(를)";
  return (last - HANGUL_FIRST) % FINAL_CONSONANTS === 0 ? "를" : "을";
}
