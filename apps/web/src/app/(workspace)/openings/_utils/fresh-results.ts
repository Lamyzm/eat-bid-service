/**
 * @module 책임: 제목 옆 단추 하나가 알릴 새 결과를 센다. 오늘을 보는 중이면 그림에 아직 없는 결과이고, 결과가 적어 이전 개찰일로 열린 화면이면 오늘 나온
 * 결과다. 그림은 누르기 전까지 바꾸지 않는다(PDR-0040 결정 7).
 */
import type { OpeningDate } from './opening-dates';

export interface FreshResults {
  readonly kind: 'redraw' | 'open-today';
  readonly count: number;
}

export function freshResults(
  days: readonly OpeningDate[],
  {
    day,
    today,
    landing,
    drawn
  }: {
    readonly day: string;
    readonly today: string;
    /** 화면을 처음 연 날이다. */
    readonly landing: string;
    /** 지금 그림이 받은 그날의 결과 수다. 아직 받지 못했으면 null이다. */
    readonly drawn: number | null;
  }
): FreshResults | null {
  const awarded = days.find((entry) => entry.day === today)?.awardedCount ?? 0;
  if (day !== today)
    return landing !== today && awarded > 0 ? { kind: 'open-today', count: awarded } : null;
  return drawn !== null && awarded > drawn ? { kind: 'redraw', count: awarded - drawn } : null;
}
