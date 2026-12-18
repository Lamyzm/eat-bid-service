/**
 * @module 책임: 학교 지난 공고 그림의 위 끝 밖 건수를 한 번 세어, 그림 왼쪽 위에 보이는 한 줄과 낭독기가 읽는 숨은 문장을 같은 수로 만든다 — 보이는
 * 기간 안에서 위 끝을 넘은 낙찰 공고와 고른 사업장의 넣은 자리를 센다(core9 school.html). 위 끝과 낙찰 문장은 공고 상세와 함께 쓰는 공용 규칙이다.
 */
import { formatCount } from '@/shared/lib/number-format';

import { pastOverCount, pastOverflowText } from '@/entities/past-award-axis/utils/past-award-axis';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export interface OverflowInput {
  readonly rows: readonly PastRow[];
  readonly from: number;
  readonly to: number;
  readonly top: number;
  /** 넣은 자리를 그리는 사업장이다. 범례에서 껐으면 null이라 내 값은 세지 않는다. */
  readonly business: { readonly businessId: string; readonly name: string } | null;
}

function counts(input: OverflowInput): { readonly awards: number; readonly own: number } {
  // 그림에 선 점과 같은 범위를 센다 — 보이는 기간 안이고 낙찰 값을 아는 공고다(크게 보기에서 확대하면 그 기간).
  const shown = input.rows.filter(
    (row) => row.at >= input.from && row.at <= input.to && row.gapPp !== null
  );
  const business = input.business;
  return {
    awards: pastOverCount(
      shown.map((row) => row.gapPp),
      input.top
    ),
    own:
      business === null
        ? 0
        : pastOverCount(
            shown.map((row) => row.own[business.businessId]?.gapPp ?? null),
            input.top
          )
  };
}

/** 그림 왼쪽 위 한 줄이다. 고른 사업장의 넣은 자리도 위 끝을 넘으면 덧붙인다. */
export function overflowLine(input: OverflowInput): string {
  const { awards, own } = counts(input);
  const line = pastOverflowText(awards, input.top);
  return own === 0 || input.business === null
    ? line
    : `${line} · ${input.business.name} 값 ${formatCount(own)}은 위 끝 밖`;
}

/** 낭독기가 읽는 같은 수의 문장이다. 그림의 한 줄은 SVG 글이라 읽히지 않는다. 넘는 것이 없으면 null이다. */
export function overflowSentence(input: OverflowInput): string | null {
  const { awards, own } = counts(input);
  if (awards === 0 && own === 0) return null;
  const edge = `${input.top.toFixed(1)}%p`;
  const parts = [
    ...(awards === 0 ? [] : [`하한선보다 ${edge} 넘게 낙찰된 공고 ${formatCount(awards)}`]),
    ...(own === 0 || input.business === null
      ? []
      : [`${input.business.name}의 값 중 하한선보다 ${edge} 넘는 값 ${formatCount(own)}`])
  ];
  return `${parts.join(', ')}은 그림 위 끝 밖이라 그리지 않았어요.`;
}
