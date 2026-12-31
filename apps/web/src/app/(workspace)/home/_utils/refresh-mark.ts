/**
 * @module 책임: 지금 보이는 홈 숫자가 낡았는지를 수집 표지와 견줘 정한다. 홈이 센 것보다 새 결과가 반영됐거나, 자정이 지나 `오늘`이 바뀌었으면 낡았다. 수집한 결과는
 * build를 기다리지 않고 홈에 들어오므로(ADR 0140) build 번호와 담은 결과 수집의 시각을 둘 다 본다. 재처리한 결과는 build로만 들어온다.
 */
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type { IntakeStatusV1Response } from '@/api/intake';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { compareResultsThrough, type BuiltRead } from './intake-mark';

type Counted = {
  readonly today: MyHomeV2Response['today'];
  readonly basis: Pick<MyHomeV2Response['basis'], 'roundSummaryBuildId' | 'collected'>;
};
type Marks = {
  readonly asOf: IntakeStatusV1Response['asOf'];
  readonly visible: Pick<
    IntakeStatusV1Response['visible'],
    'roundSummaryBuildId' | 'resultsThrough'
  >;
};

/** 홈 집계가 나온 build와 담은 결과 수집의 시각이다. 집계는 결과 갈래만 읽는다. */
export function homeBuilt({ basis }: Pick<MyHomeV2Response, 'basis'>): BuiltRead {
  return {
    asOf: basis.asOf,
    builds: { results: basis.roundSummaryBuildId },
    resultsThrough: basis.collected?.resultsThrough
  };
}

/** build 번호는 늘기만 한다. 표지가 캐시에서 늦게 와 홈보다 앞선 번호면 다시 읽지 않는다. */
function isNewer(visible: string | null, counted: string | null): boolean {
  if (visible === null) return false;
  return counted === null || BigInt(visible) > BigInt(counted);
}

/** 다시 읽어야 하면 그 까닭을 가리키는 이름이다. 같은 이름으로는 한 번만 읽는다 — 홈이 여전히 앞 숫자를 답하더라도 다음 표지까지 기다린다. */
export function refreshMark(home: Counted, marks: Marks): string | null {
  const day = kstDateTextOf(instantMilliseconds(marks.asOf));
  const { roundSummaryBuildId: visible, resultsThrough } = marks.visible;
  const isOld =
    day > home.today ||
    isNewer(visible, home.basis.roundSummaryBuildId) ||
    compareResultsThrough(home.basis.collected?.resultsThrough, resultsThrough) < 0;
  return isOld ? `${day} ${visible} ${resultsThrough}` : null;
}
