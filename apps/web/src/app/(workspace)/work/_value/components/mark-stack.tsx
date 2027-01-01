/** @module 책임: 넣은 공고, 추천이 있는 공고, 값이 없는 공고의 수를 한 막대에 이어 그린다. 눕힐지 세울지는 놓이는 자리의 CSS가 정한다. 수는 곁의 글이 말한다. */
import type { CSSProperties } from 'react';

import type { MarkCounts } from '../utils/present-firms';
import '@/app/(workspace)/work/_components/mark-legend.css';
import './mark-stack.css';

const ORDER = ['entered', 'offer', 'none'] as const;

export function MarkStack({
  counts,
  ratio = 1
}: {
  readonly counts: MarkCounts;
  /** 가장 긴 막대를 1로 본 길이다. */
  readonly ratio?: number;
}) {
  return (
    <span aria-hidden data-slot='mark-stack' style={{ '--ratio': ratio } as CSSProperties}>
      {ORDER.filter((mark) => counts[mark] > 0).map((mark) => (
        <i key={mark} data-mark={mark} style={{ flexGrow: counts[mark] }} />
      ))}
    </span>
  );
}
