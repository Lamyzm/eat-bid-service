/**
 * @module 책임: 운영자 판의 eatbid 값이 어떤 값(학습 값·계산식 값)으로 셈했는지를 값 종류별 공고 수 라벨로 그린다(#403). 사장님 판에는
 * 서지 않고, 운영자가 업체에 보여 주거나 인쇄할 때도 빠진다(#444).
 */
import { formatCount } from '@/shared/lib/number-format';

import { cn } from '@/shared/lib/cn';

import { hiddenWhilePresenting } from '../utils/presenting';
import type { ValueKindTally } from '../utils/value-kind-tally';

const KINDS = [
  ['learned', '학습 값'],
  ['formula', '계산식 값']
] as const;

export function ValueKindChips({ tally }: { readonly tally: ValueKindTally | undefined }) {
  if (tally === undefined) return null;
  const shown = KINDS.filter(([key]) => tally[key] > 0);
  if (shown.length === 0) return null;
  return (
    <span
      data-slot='value-kinds'
      className={cn('inline-flex flex-wrap gap-1.5 align-middle', hiddenWhilePresenting)}
    >
      {/* 곁의 낙찰 건수와 섞여 읽히지 않게 스크린리더에 묶음 이름을 먼저 준다. */}
      <span className='sr-only'>값 종류</span>
      {shown.map(([key, word]) => (
        <span
          key={key}
          className='rounded-chip bg-press px-1.5 py-0.5 text-label font-semibold whitespace-nowrap text-ink-2 tabular-nums'
        >
          {word} {formatCount(tally[key])}
        </span>
      ))}
    </span>
  );
}
