/**
 * @module 책임: 마지막으로 확인한 뒤 새로 나온 결과를 가린다 — 기본 칸의 `새 결과 N건`, 펼친 줄의 표지, 확인했다고 저장할 시각. 확인한 시각은 계정에 하나라
 * 사업장을 좁혀 보는 동안에는 표지도 저장도 없다(좁힌 화면에서 확인하면 보지 않은 사업장의 결과까지 본 것이 된다). 개찰 없는 날에도 없다.
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { compareInstants, type OpenedNotice } from '@/app/(workspace)/home/_utils/notices';

export interface NewResults {
  readonly count: number;
  readonly seenThrough: string;
  /** 확인했다고 저장할 시각이다. 응답이 준 가장 늦은 발행 시각이라, 읽은 뒤 들어온 결과는 확인한 것이 되지 않는다. */
  readonly latestPublishedAt: string;
}

export function newResultsOf(
  { situation, openingDay }: Pick<MyHomeV2Response, 'situation' | 'openingDay'>,
  pickedBusinesses: readonly string[]
): NewResults | null {
  if (pickedBusinesses.length > 0 || situation.kind !== 'new-results' || situation.total === 0)
    return null;
  if (openingDay.kind === 'rows' && !openingDay.today) return null;
  return {
    count: situation.total,
    seenThrough: situation.seenThrough,
    latestPublishedAt: situation.latestPublishedAt
  };
}

export function isNewNotice(notice: OpenedNotice, fresh: NewResults | null): boolean {
  return (
    fresh !== null &&
    notice.publishedAt !== null &&
    compareInstants(notice.publishedAt, fresh.seenThrough) > 0
  );
}
