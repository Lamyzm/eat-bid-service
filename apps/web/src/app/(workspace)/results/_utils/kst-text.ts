/** @module 책임: 결과 화면이 쓰는 날짜·달 글을 한곳에서 내준다. 공통 글은 `shared/lib/kst-text`의 것이고, 다른 해를 드러내는 꼴(`25.11.23`)은 결과 화면이 정한다. */
import { dateText } from '@/shared/lib/kst-text';

export {
  dateText,
  kstDayOf as openingDay,
  monthNumber,
  monthTitle,
  shiftMonth,
  timeText
} from '@/shared/lib/kst-text';

/** 올해면 `11월 23일`, 다른 해면 `2025년 11월 23일`이다. */
export function dayInYear(day: string, thisMonth: string): string {
  const year = day.slice(0, 4);
  return year === thisMonth.slice(0, 4) ? dateText(day) : `${year}년 ${dateText(day)}`;
}

/** 표의 좁은 칸에 적는 날짜다: 올해면 `11.23`, 다른 해면 `25.11.23`이다. */
export function shortDay(day: string, thisMonth: string): string {
  const text = `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`;
  return day.slice(0, 4) === thisMonth.slice(0, 4) ? text : `${day.slice(2, 4)}.${text}`;
}
