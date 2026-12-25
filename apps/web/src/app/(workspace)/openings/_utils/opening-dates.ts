/**
 * @module 책임: 개찰일 목록에서 처음 여는 날, 앞뒤 화살표가 가는 날, 달력에서 누를 수 있는 날을 정한다. 목록은 이른 날부터이고 공고가 없는 날은 들어 있지
 * 않다(PDR-0040 결정 6).
 */
import { countIn, type DayCounts } from './area-rules';

export interface OpeningDate extends DayCounts {
  /** 낙찰이 나온 공고 수다. */
  readonly awardedCount: number;
}

/** 이른 아침의 오늘은 줄이 한두 개뿐이다. 결과가 이만큼 나오거나 그날 공고의 절반을 넘어야 오늘을 먼저 연다. */
const ENOUGH_TODAY = 13;

function readyToOpen({ day, total, awardedCount }: OpeningDate, today: string): boolean {
  if (day < today) return awardedCount > 0;
  return awardedCount >= ENOUGH_TODAY || awardedCount * 2 > total;
}

/** 결과가 나온 가장 최근 개찰일이다. 1년 안에 하나도 없으면 null이다. */
export function latestReadyDay(days: readonly OpeningDate[], today: string): string | null {
  return days.findLast((entry) => entry.day <= today && readyToOpen(entry, today))?.day ?? null;
}

/** 주소의 날짜를 여는 날로 바꾼다. 앞으로 올 날과 목록보다 이른 날은 가장 최근 개찰일로 보낸다. */
export function dayToOpen(
  requested: string | null,
  { from, days }: { readonly from: string; readonly days: readonly OpeningDate[] },
  today: string
): string | null {
  if (requested !== null && requested <= today && requested >= from) return requested;
  return latestReadyDay(days, today);
}

/** 고른 지역과 범위에 공고가 있는 옆 날이다. 없으면 null이고 화살표가 멈춘다. */
export function neighborDay(
  day: string,
  direction: 1 | -1,
  days: readonly DayCounts[],
  { sido, today }: { readonly sido: string | null; readonly today: string }
): string | null {
  const open = (entry: DayCounts) => entry.day <= today && countIn(entry, sido) > 0;
  const beside =
    direction === 1
      ? days.find((entry) => entry.day > day && open(entry))
      : days.findLast((entry) => entry.day < day && open(entry));
  return beside?.day ?? null;
}
