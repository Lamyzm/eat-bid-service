/** @module 책임: 넣을 공고가 `오늘`로 쓸 KST 날을 준다. 브라우저 시계를 쓰지 않고, 화면을 켜 둔 채 자정을 넘기면 수집 표지의 서버 시각으로 날이 바뀐다. */
'use client';

import { kstDayOf } from '../_utils/day-text';
import { useIntakeMarks } from './use-intake-marks';
import { useNoticeScope } from './use-notice-scope';

export function useToday(): string {
  const { firstDay } = useNoticeScope();
  const marks = useIntakeMarks();
  const marked = marks === null ? firstDay : kstDayOf(marks.asOf);
  return marked > firstDay ? marked : firstDay;
}
