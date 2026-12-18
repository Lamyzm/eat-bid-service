/**
 * @module 책임: 학교 지난 공고 그림 왼쪽 위의 넘는 공고 한 줄을 정한다 — 보이는 기간 안에서 위 끝을 넘은 낙찰 공고와, 고른 사업장의 넣은 자리 중
 * 위 끝을 넘은 것을 센다(core9 school.html). 위 끝과 낙찰 문장은 공고 상세와 함께 쓰는 공용 규칙이다.
 */
import { formatCount } from '@/shared/lib/number-format';

import { pastOverCount, pastOverflowText } from '@/entities/past-award-axis/utils/past-award-axis';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export function overflowLine(input: {
  readonly rows: readonly PastRow[];
  readonly from: number;
  readonly to: number;
  readonly top: number;
  /** 넣은 자리를 그리는 사업장이다. 범례에서 껐으면 null이라 내 값은 세지 않는다. */
  readonly business: { readonly businessId: string; readonly name: string } | null;
}): string {
  // 크게 보기에서 확대하면 그 기간 안 공고만 센다 — 그림에 선 점과 같은 범위여야 한다.
  const shown = input.rows.filter((row) => row.at >= input.from && row.at <= input.to);
  const awards = pastOverflowText(
    pastOverCount(
      shown.map((row) => row.gapPp),
      input.top
    ),
    input.top
  );
  const business = input.business;
  if (business === null) return awards;
  const own = pastOverCount(
    shown.map((row) => row.own[business.businessId]?.gapPp ?? null),
    input.top
  );
  return own === 0 ? awards : `${awards} · ${business.name} 값 ${formatCount(own)}은 위 끝 밖`;
}
