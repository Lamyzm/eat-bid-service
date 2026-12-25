/**
 * @module 책임: 분포 조회의 달력 경계인 KST 달 값과 그 이동·거리·SQL 표현을 소유한다.
 *
 * 달은 시각이 아니라 달력 구간이다. `Instant`나 `Date`로 나르면 어느 시간대의 달인지가 값에서
 * 사라지고, 일반 문자열로 나르면 `2026-1`과 `2026-10`의 정렬이 무너진다(AGENTS 15).
 */
import { Temporal } from "@eatbid/domain";

declare const kstMonthBrand: unique symbol;

export type KstMonth = string & { readonly [kstMonthBrand]: "KstMonth" };

const KST_MONTH_PATTERN = /^[0-9]{4}-(?:0[1-9]|1[0-2])$/;
/**
 * 제품의 달력 경계는 KST 하나다. 달과 날의 두 값이 서로 다른 시간대를 쓰면 같은 관측이 두 구간에
 * 속하므로 시간대 이름은 여기 한 번만 선언하고 날 값(`kst-day.ts`)과 그 SQL 표현이 이것을 참조한다.
 */
export const KST_TIME_ZONE = "Asia/Seoul";

export function kstMonth(value: string): KstMonth {
  if (!KST_MONTH_PATTERN.test(value)) throw new RangeError(`KST month must be YYYY-MM but was ${value}`);
  return value as KstMonth;
}

/**
 * 이 시각부터 한국은 늘 UTC+9다. 마지막 서머타임이 1988년 10월 9일에 끝났고, 경계 계산에 여유를 두려고 다음 해 첫날로 잡았다. 한국이 시간대나
 * 서머타임을 다시 바꾸면 런타임의 시간대 자료를 올리는 것만으로는 답이 바뀌지 않으므로 이 구간의 끝을 정해야 한다. 시험이 쓰는 시간대 자료에 그 변경이
 * 들어오면 `kst-calendar.test.ts`의 비교가 실패해 알린다.
 */
const FIXED_OFFSET_FROM = Temporal.Instant.from("1989-01-01T00:00:00Z").epochMilliseconds;
const FIXED_OFFSET_MILLISECONDS = 9 * 60 * 60 * 1000;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/** KST 달력의 한 날이다. `month`는 1~12, `day`는 1부터다. */
interface KstCalendarDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/**
 * 시각이 속한 KST 달력의 날이다. 달(`kstMonthOf`)과 날(`kstDateOf`)이 함께 쓴다.
 *
 * UTC+9로 고정된 구간은 Temporal의 시간대 변환을 거치지 않고 정수로 센다. 변환은 부를 때마다 시간대 규칙을 찾고 객체를 여럿 만드는데, 긴 기간의 결과는
 * 이 함수를 수만 번 불러 그동안 서버가 다른 요청에 답하지 못했다(#1451). 그 앞의 시각은 시차가 여러 번 바뀌어 Temporal이 센다.
 */
export function kstCalendarDayOf(instant: Temporal.Instant): KstCalendarDay {
  const milliseconds = instant.epochMilliseconds;
  if (milliseconds < FIXED_OFFSET_FROM) {
    const { year, month, day } = instant.toZonedDateTimeISO(KST_TIME_ZONE);
    return { year, month, day };
  }
  return civilDayOf(Math.floor((milliseconds + FIXED_OFFSET_MILLISECONDS) / DAY_MILLISECONDS));
}

/**
 * 1970-01-01부터 센 날 수(0 이상)를 그레고리력 날로 바꾼다. 윤일이 해의 끝에 오도록 3월에 시작하는 해로 세어 달 길이 표와 윤년 분기 없이
 * 센다(Howard Hinnant, `civil_from_days`).
 */
function civilDayOf(epochDay: number): KstCalendarDay {
  // 0000-03-01부터 센 날이다. 400년은 늘 146,097일이다.
  const days = epochDay + 719_468;
  const era = Math.floor(days / 146_097);
  const dayOfEra = days - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1_460) + Math.floor(dayOfEra / 36_524) - Math.floor(dayOfEra / 146_096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthFromMarch = Math.floor((5 * dayOfYear + 2) / 153);
  const month = monthFromMarch < 10 ? monthFromMarch + 3 : monthFromMarch - 9;
  return {
    year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0),
    month,
    day: dayOfYear - Math.floor((153 * monthFromMarch + 2) / 5) + 1,
  };
}

/** 개찰 시각이 속한 KST 달이다. 낙찰은 개찰의 결과이므로 공고가 아니라 개찰이 속한 달에 센다. */
export function kstMonthOf(instant: Temporal.Instant): KstMonth {
  const { year, month } = kstCalendarDayOf(instant);
  return kstMonth(`${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}`);
}

/** KST 달이 시작하는 시각이다. 개찰 시각 창 `[openedFrom, openedBefore)`의 달 경계로 쓴다. */
export function kstMonthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

function ordinalOf(month: KstMonth): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

function fromOrdinal(ordinal: number): KstMonth {
  const year = Math.floor(ordinal / 12);
  const monthOfYear = ordinal % 12 + 1;
  return kstMonth(`${year.toString().padStart(4, "0")}-${monthOfYear.toString().padStart(2, "0")}`);
}

export function shiftKstMonth(month: KstMonth, months: number): KstMonth {
  return fromOrdinal(ordinalOf(month) + months);
}

/** 양끝을 포함한 달 수다. 같은 달이면 1이고 뒤집힌 구간이면 0 이하가 된다. */
export function kstMonthSpan(from: KstMonth, to: KstMonth): number {
  return ordinalOf(to) - ordinalOf(from) + 1;
}

export function kstMonthsBetween(from: KstMonth, to: KstMonth): KstMonth[] {
  const months: KstMonth[] = [];
  for (let ordinal = ordinalOf(from); ordinal <= ordinalOf(to); ordinal += 1) months.push(fromOrdinal(ordinal));
  return months;
}

/** mart의 `month_kst`는 그 달 1일 `date`다. 조회 술어가 쓰는 표현을 여기 한 곳이 만든다. */
export function kstMonthFirstDayText(month: KstMonth): string {
  return `${month}-01`;
}

/**
 * 그 달의 마지막 날이다. 달 하나를 양끝 포함 날짜 구간으로 말해야 하는 자리(분석의 달별 보유율)가
 * 쓴다. 느린 자리가 아니므로 28·29·30·31을 직접 세지 않고 Temporal에 맡긴다.
 */
export function kstMonthLastDayText(month: KstMonth): string {
  const yearMonth = Temporal.PlainYearMonth.from(month);
  return `${month}-${yearMonth.daysInMonth.toString().padStart(2, "0")}`;
}
