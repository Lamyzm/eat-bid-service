/**
 * @module 책임: 수집 표지로 결과 화면이 고를 두 가지 — 개찰 결과 수집이 늦었는지와 마지막 수집 시각, 보이는 숫자가 낡았는지 — 를 정한다. 늦음 판정은 서버가
 * 한다(ADR 0121 결정 5).
 */
import type { IntakeStatusV1Response } from '@/api/intake';
import { compareInstants } from '@/shared/lib/instant-clock';

import { dateText, openingDay, timeText } from './kst-text';

/** 결과 수집이 늦지 않았거나 표지를 못 읽었으면 null이다. 모르는 늦음을 지어내지 않는다. */
export function lateReach(
  marks: IntakeStatusV1Response | null
): { readonly reach: string | null } | null {
  if (marks === null || marks.results.state !== 'late') return null;
  const through = marks.visible.resultsThrough ?? null;
  if (through === null) return { reach: null };
  const day = openingDay(through);
  const time = timeText(through);
  return {
    reach: `마지막 수집 ${day === openingDay(marks.asOf) ? time : `${dateText(day)} ${time}`}`
  };
}

/** 화면이 읽은 답이다. `asOf`는 서버가 그 답을 읽은 시각이다. */
interface CountedRead {
  readonly roundSummaryBuildId: string | null;
  readonly asOf: string;
}

/**
 * 화면의 답에 아직 없는 결과가 있을 수 있으면 그 까닭(build 번호, 수집을 마친 시각)을 적은 글이다. 같은 글로는 한 번만 다시 읽는다. 둘 다 보는 까닭은 정기 수집의
 * 결과는 build보다 먼저 답에 들어오고, 재처리한 결과는 build로만 들어오기 때문이다. 새 결과가 없던 수집에도 시각은 앞으로 가므로 새 결과가 있다는 뜻은 아니다.
 */
export function unreadMark(counted: CountedRead, marks: IntakeStatusV1Response): string | null {
  const { roundSummaryBuildId: build, resultsThrough: through } = marks.visible;
  const isBuildNewer = build !== null && isLaterBuild(build, counted.roundSummaryBuildId);
  const isThroughLater = through != null && compareInstants(through, counted.asOf) > 0;
  return isBuildNewer || isThroughLater ? `${build} ${through}` : null;
}

/** build 번호는 늘기만 한다. 표지가 늦게 와 더 앞선 번호면 새것이 아니다. */
function isLaterBuild(build: string, counted: string | null): boolean {
  return counted === null || BigInt(build) > BigInt(counted);
}
