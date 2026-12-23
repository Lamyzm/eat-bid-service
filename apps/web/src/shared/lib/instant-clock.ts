/**
 * @module 책임: 계약의 UTC instant 글(`2026-11-23T02:00:00Z`)과 KST 달 글(`2026-11`)을 그림 가로축 밀리초와 KST 날짜 글(`11월 23일`)로
 * 옮긴다. 브라우저가 낙찰 점(공고 상세 지역 점·학교 상세 전국 점)을 그릴 때 쓰므로 `Temporal` runtime(서버 전용)과 `Date`(금지)를 쓰지 않고
 * 달력 셈만 한다.
 */

const DAY = 86_400_000;
/** 한국은 1988년 뒤로 일광 절약 시간이 없어 UTC+9 고정이다. 계약의 instant는 그 뒤 시각뿐이다. */
const KST_OFFSET = 9 * 3_600_000;
const KST_MONTH = /^(\d{4})-(\d{2})$/;
const KST_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?Z$/;

/** 그레고리력 날짜의 1970-01-01부터 날 수다(Howard Hinnant `days_from_civil`). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

/** 날 수를 해·달·날로 되돌린다(`civil_from_days`). */
function civilFromDays(days: number): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const month = mp < 10 ? mp + 3 : mp - 9;
  return {
    year: yoe + era * 400 + (month <= 2 ? 1 : 0),
    day: doy - Math.floor((153 * mp + 2) / 5) + 1,
    month
  };
}

/** 계약 instant의 밀리초다. 모양이 틀리면 계약 위반이라 던진다 — 0으로 메우면 점이 1970년에 놓인다. */
export function instantMilliseconds(instant: string): number {
  const match = INSTANT.exec(instant);
  if (match === null) throw new RangeError(`UTC instant 글이 아니다: ${instant}`);
  const [, year, month, day, hour, minute, second, fraction = ''] = match;
  const millis = Number(fraction.slice(0, 3).padEnd(3, '0'));
  return (
    daysFromCivil(Number(year), Number(month), Number(day)) * DAY +
    ((Number(hour) * 60 + Number(minute)) * 60 + Number(second)) * 1000 +
    millis
  );
}

/**
 * 두 instant 글의 앞뒤다. 앞이 이르면 음수, 같으면 0이다. 발행 시각은 마이크로초까지 오므로 밀리초(`instantMilliseconds`)로 줄여 견주면 같은
 * 밀리초에 나온 둘의 앞뒤를 놓친다. 초까지는 자리가 늘 같아 글로, 그 아래는 자리를 맞춰 글로 견준다. 큰 정수나 `Temporal`을 브라우저에 싣지 않는다.
 */
export function compareInstants(left: string, right: string): number {
  const [a, b] = [instantDigits(left), instantDigits(right)];
  if (a.toSecond !== b.toSecond) return a.toSecond < b.toSecond ? -1 : 1;
  const places = Math.max(a.fraction.length, b.fraction.length);
  const [x, y] = [a.fraction.padEnd(places, '0'), b.fraction.padEnd(places, '0')];
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

function instantDigits(instant: string): { readonly toSecond: string; readonly fraction: string } {
  const match = INSTANT.exec(instant);
  if (match === null) throw new RangeError(`UTC instant 글이 아니다: ${instant}`);
  return { toSecond: match.slice(1, 7).join(''), fraction: match[7] ?? '' };
}

/** 밀리초 시각의 KST 날짜 글 `11월 23일`이다. */
export function kstMonthDayOf(milliseconds: number): string {
  const { month, day } = civilFromDays(Math.floor((milliseconds + KST_OFFSET) / DAY));
  return `${month}월 ${day}일`;
}

/** 밀리초 시각의 KST 짧은 날짜 글 `12-15`다(ui-words 날짜 꼴). 연도는 화면이 오늘을 알 때만 따로 붙인다. */
export function kstShortDateOf(milliseconds: number): string {
  const { month, day } = civilFromDays(Math.floor((milliseconds + KST_OFFSET) / DAY));
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 밀리초 시각의 KST 달 글 `2026-11`이다(계약의 KST 달 글과 같은 꼴). */
export function kstMonthTextOf(milliseconds: number): string {
  const { year, month } = civilFromDays(Math.floor((milliseconds + KST_OFFSET) / DAY));
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * KST 달(`2026-11`) 한가운데의 밀리초다 — 그 달 첫날 자정과 다음 달 첫날 자정의 가운데. 달별 값(가운데 값)을 그 달 눈금 사이에 놓을 때
 * 쓴다. 모양이 틀리면 계약 위반이라 던진다.
 */
export function kstMonthMiddleMilliseconds(month: string): number {
  const match = KST_MONTH.exec(month);
  if (match === null) throw new RangeError(`KST 달 글이 아니다: ${month}`);
  const year = Number(match[1]);
  const index = Number(match[2]);
  const start = daysFromCivil(year, index, 1);
  const next = index === 12 ? daysFromCivil(year + 1, 1, 1) : daysFromCivil(year, index + 1, 1);
  return ((start + next) / 2) * DAY - KST_OFFSET;
}

/** KST 날짜 글(`2026-11-23`)의 1970-01-01부터 날 수다. 날짜 사이 거리와 요일을 셀 때 쓴다. 모양이 틀리면 계약 위반이라 던진다. */
export function kstDateDays(date: string): number {
  const match = KST_DATE.exec(date);
  if (match === null) throw new RangeError(`KST 날짜 글이 아니다: ${date}`);
  return daysFromCivil(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** 날 수를 KST 날짜 글(`2026-11-23`)로 되돌린다. */
export function kstDateTextOfDays(days: number): string {
  const { year, month, day } = civilFromDays(days);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 밀리초 시각의 KST 날짜 글 `2026-11-23`이다(계약의 KST 날짜 글과 같은 꼴). */
export function kstDateTextOf(milliseconds: number): string {
  return kstDateTextOfDays(Math.floor((milliseconds + KST_OFFSET) / DAY));
}

/** 밀리초 시각의 KST 시·분이다. 개찰 시각을 시간대로 묶고 `11:00`으로 쓸 때 쓴다. */
export function kstTimeOf(milliseconds: number): {
  readonly hour: number;
  readonly minute: number;
} {
  const minutes = Math.floor((milliseconds + KST_OFFSET) / 60_000);
  const ofDay = minutes - Math.floor(minutes / 1440) * 1440;
  return { hour: Math.floor(ofDay / 60), minute: ofDay % 60 };
}
