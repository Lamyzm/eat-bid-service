/**
 * @module 책임: 지난 낙찰 옆에 세울 지역의 달마다 값을 어느 기간으로 물을지 정한다. 회차 조회와 같은 두 해이고, 오래된 공고면 그 공고의 앞뒤로 옮긴다.
 */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays
} from '@/shared/lib/instant-clock';

/** 회차 조회의 기간(24개월)과 같다. */
const DAYS = 731;

export interface RegionWindow {
  readonly from: string;
  readonly to: string;
}

/** 회차 조회의 `around`처럼 개찰한 달의 한 해 앞에서 시작한다. 두 해가 오늘을 넘으면 오늘에서 끝나도록 앞으로 옮긴다. */
export function regionWindow(openedAt: string | null, today: string): RegionWindow {
  const latest = kstDateDays(today) - DAYS;
  const from = openedAt === null ? latest : Math.min(latest, kstDateDays(yearBefore(openedAt)));
  return { from: kstDateTextOfDays(from), to: kstDateTextOfDays(from + DAYS) };
}

/** 개찰한 달의 한 해 앞 첫날이다. */
function yearBefore(openedAt: string): string {
  const [year, month] = kstDateTextOf(instantMilliseconds(openedAt)).split('-');
  return `${Number(year) - 1}-${month}-01`;
}
