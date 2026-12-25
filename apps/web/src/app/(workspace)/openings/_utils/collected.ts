/** @module 책임: 수집 표지로 오늘 제목 옆에 쓸 마지막 수집 시각과, 보는 날의 결과를 아직 다 읽지 못했는지를 정한다. */
import type { IntakeStatusV1Response } from '@/api/intake';
import { isLaneUnread } from '@/shared/lib/intake-unread';
import { kstDayOf, sinceText } from '@/shared/lib/kst-text';

/** 오늘을 볼 때만 쓴다. 마지막으로 수집한 날이 오늘이 아니면 그날을 함께 적는다. */
export function collectedText(
  marks: IntakeStatusV1Response | null,
  { day, today }: { readonly day: string; readonly today: string }
): string | null {
  const through = marks?.visible.resultsThrough ?? null;
  if (marks === null || through === null || day !== today) return null;
  return `마지막 수집 ${sinceText(through, marks.asOf)}`;
}

/** 수집이 밀려 그날의 결과를 다 읽지 못했는가다. 그날이 지난 뒤에 수집한 적이 있으면 지금 밀려 있어도 그날의 결과는 읽었다. */
export function isDayUnread(marks: IntakeStatusV1Response | null, day: string): boolean {
  if (marks === null) return false;
  const through = marks.visible.resultsThrough;
  if (!isLaneUnread({ late: marks.results.state === 'late', through, asOf: marks.asOf }))
    return false;
  return through == null || kstDayOf(through) <= day;
}
