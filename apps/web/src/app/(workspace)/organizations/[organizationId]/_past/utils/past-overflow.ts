/**
 * @module 책임: 학교 지난 공고 그림의 위 끝 밖 건수를 한 번 세어, 그림 왼쪽 위에 보이는 한 줄과 낭독기가 읽는 숨은 문장을 같은 수로 만든다 — 보이는
 * 기간 안에서 위 끝을 넘은 낙찰 공고와 고른 사업장의 넣은 자리를 센다(core9 school.html). 위 끝과 문장은 공고 상세와 함께 쓰는 공용 규칙이다.
 */
import {
  pastOverCount,
  pastOverflowLines,
  pastOverflowText
} from '@/entities/past-award-axis/utils/past-award-axis';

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

function overflowInput(input: OverflowInput) {
  const { awards, own } = counts(input);
  return {
    awards,
    own: input.business === null ? null : { name: input.business.name, count: own },
    top: input.top
  };
}

/**
 * 그림 왼쪽 위 줄이다. 문장이 길어 SVG 한 줄로는 좁은 판에서 잘리므로 뜻이 끊기지 않는 자리에서 두 줄로 나눈다(#1136). 넘는 것이 없으면
 * 빈 목록이라 그림 크기는 그대로다. 낱말은 공고 상세와 같은 공용 규칙이 정한다.
 */
export function overflowLines(input: OverflowInput): readonly string[] {
  return pastOverflowLines(overflowInput(input)) ?? [];
}

/** 낭독기가 읽는 같은 문장이다. 그림의 줄은 SVG 글이라 읽히지 않는다. 넘는 것이 없으면 null이다. */
export function overflowSentence(input: OverflowInput): string | null {
  const text = pastOverflowText(overflowInput(input));
  return text === null ? null : `${text}.`;
}
