/** @module 책임: 오늘을 보는 동안 제목 옆에 쓰는 마지막 수집 시각의 글을 정한다. 수집 표지가 오늘 것이 아니면 쓰지 않는다. */
import { kstDayOf, timeText } from '@/shared/lib/kst-text';

export function collectedText(
  resultsThrough: string | null | undefined,
  { day, today }: { readonly day: string; readonly today: string }
): string | null {
  if (resultsThrough == null || day !== today || kstDayOf(resultsThrough) !== today) return null;
  return `마지막 수집 ${timeText(resultsThrough)}`;
}
