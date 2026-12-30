/**
 * @module 책임: 홈이 쓰는 날짜·시각 글을 한곳에서 내준다. 날짜·달 글은 `shared/lib/kst-text`의 것이고, 오늘까지의 거리(`내일`)와 남은 시간(`18분`)은 홈이 정한다.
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

const MINUTE = 60_000;

/** 오늘이면 `오늘`, 내일이면 `내일`, 그 밖은 `27일`이다. 다음 개찰은 31일 안이라 날짜만으로 달이 헷갈리지 않는다. */
export function relativeDay(day: string, today: string): string {
  const distance = kstDateDays(day) - kstDateDays(today);
  if (distance === 0) return '오늘';
  if (distance === 1) return '내일';
  return `${Number(day.slice(8))}일`;
}

/** 남은 시간을 분까지 쓴다: `18분`, `2시간 5분`. 초가 남으면 올린다 — 10:42:30의 11:00은 `18분`이다. */
export function leftMinutesText(milliseconds: number): string {
  const total = Math.max(1, Math.ceil(milliseconds / MINUTE));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes}분`;
  return minutes === 0 ? `${hours}시간` : `${hours}시간 ${minutes}분`;
}

/** 초까지 세는 남은 시간이다: `17분`과 `59초`. 초는 굴리지 않고 글자만 바꾸므로 나누어 준다. */
export interface LeftClock {
  readonly minutes: string;
  readonly seconds: string;
}

export function leftClock(milliseconds: number): LeftClock {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return {
    minutes: hours === 0 ? `${minutes}분` : `${hours}시간 ${minutes}분`,
    seconds: `${String(total % 60).padStart(2, '0')}초`
  };
}
