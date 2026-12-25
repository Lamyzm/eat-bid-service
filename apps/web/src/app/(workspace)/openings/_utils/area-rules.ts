/**
 * @module 책임: 어느 시도로 열지와 지역 단추의 건수를 정한다. 지역은 eaT 공고지역의 코드값 id이고 참가제한지역이 아니다(AGENTS 6). 두 개찰일 목록만 보고
 * 정하므로 하루 본문을 받기 전에 답이 나온다.
 */
export interface SidoCount {
  readonly sidoCodeValueId: string | null;
  readonly count: number;
}
export interface DayCounts {
  readonly day: string;
  readonly total: number;
  readonly bySido: readonly SidoCount[];
}

/** 이보다 공고가 많은 날은 내 시도로 연다. 1366 폭에서 줄 하나에 3px이 남는 한계다(PDR-0040 결정 6). */
export const CROWDED_DAY = 370;

/** 주소의 `area`다. `all`은 전국을 직접 고른 것이고, null은 고르지 않은 것이다. */
export type AreaChoice = 'all' | (string & {}) | null;

/** 그날 내 공고가 가장 많은 시도, 없으면 최근 1년에 가장 많이 넣은 시도, 그것도 없으면 그날 개찰이 가장 많은 시도다. */
export function homeSido(
  day: string,
  days: readonly DayCounts[],
  myDays: readonly DayCounts[]
): string | null {
  return (
    largest(countsOn(day, myDays)) ??
    largest(myDays.flatMap((entry) => entry.bySido)) ??
    largest(countsOn(day, days))
  );
}

/** 직접 고른 지역은 날짜를 옮겨도 유지하고, 고르지 않았으면 날마다 규칙을 다시 적용한다. null은 전국이다. */
export function shownSido(choice: AreaChoice, total: number, home: string | null): string | null {
  if (choice === 'all') return null;
  if (choice !== null) return choice;
  return total > CROWDED_DAY ? home : null;
}

/** 그날 그 지역의 공고 수다. 지역이 null이면 전국이고, 목록에 없는 날은 0이다. */
export function countIn(entry: DayCounts | undefined, sido: string | null): number {
  if (entry === undefined) return 0;
  if (sido === null) return entry.total;
  return entry.bySido.find(({ sidoCodeValueId }) => sidoCodeValueId === sido)?.count ?? 0;
}

function countsOn(day: string, days: readonly DayCounts[]): readonly SidoCount[] {
  return days.find((entry) => entry.day === day)?.bySido ?? [];
}

function largest(counts: readonly SidoCount[]): string | null {
  const sums = new Map<string, number>();
  for (const { sidoCodeValueId: sido, count } of counts)
    if (sido !== null) sums.set(sido, (sums.get(sido) ?? 0) + count);
  let best: readonly [string, number] | null = null;
  for (const entry of sums) if (best === null || entry[1] > best[1]) best = entry;
  return best?.[0] ?? null;
}
