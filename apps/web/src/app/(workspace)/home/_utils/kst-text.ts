/**
 * @module 책임: 홈이 쓰는 날짜·시각 글을 한곳에서 내준다. 날짜·달 글은 `shared/lib/kst-text`의 것이고, 오늘까지의 거리(`내일`)는 홈이 정한다.
 */
import { kstDateDays } from '@/shared/lib/instant-clock';

export {
  dateText,
  daysOfMonth,
  dayTitle,
  monthNumber,
  monthTitle,
  shiftMonth,
  timeText,
  weekdayName,
  weekdayOf
} from '@/shared/lib/kst-text';

/** 오늘이면 `오늘`, 내일이면 `내일`, 그 밖은 `27일`이다. 다음 개찰은 31일 안이라 날짜만으로 달이 헷갈리지 않는다. */
export function relativeDay(day: string, today: string): string {
  const distance = kstDateDays(day) - kstDateDays(today);
  if (distance === 0) return '오늘';
  if (distance === 1) return '내일';
  return `${Number(day.slice(8))}일`;
}
