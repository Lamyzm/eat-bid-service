/** @module 책임: 고른 달 전체의 숫자 셋(값이 나간 공고, 두 곳 이상 연 공고, 늦은 순서를 가장 자주 받은 사업장)을 하늘색 띠로 그린다. */
import type { OperatorValueOrderBoardV1Response } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { businessName, NOTHING } from '../utils/present-value-orders';

function Fact({
  label,
  value,
  note
}: {
  readonly label: string;
  readonly value: string;
  readonly note?: string;
}) {
  return (
    <div className='grid content-start gap-0.5 border-brand-weak-2 px-6 py-4.5 text-ink-1 max-lg:not-first:border-t lg:not-first:border-l'>
      <dt className='text-label font-medium text-ink-2'>{label}</dt>
      <dd className='grid min-w-0'>
        <span className='truncate text-value font-extrabold tracking-tight tabular-nums'>
          {value}
        </span>
        {note === undefined ? null : (
          <span className='text-label font-medium text-ink-2'>{note}</span>
        )}
      </dd>
    </div>
  );
}

export function SummaryFacts({
  summary,
  refreshing
}: {
  readonly summary: OperatorValueOrderBoardV1Response['summary'];
  /** 새로 고른 달을 읽는 중이면 앞 달의 숫자라 흐리게 둔다. */
  readonly refreshing: boolean;
}) {
  const later = summary.mostOftenLater;
  return (
    <dl
      className={cn(
        'grid overflow-hidden rounded-summary bg-brand-weak transition-opacity lg:grid-cols-[11fr_11fr_14fr]',
        refreshing && 'opacity-60'
      )}
    >
      <Fact label='값이 나간 공고' value={formatCount(summary.noticeCount)} />
      <Fact label='두 곳 이상 연 공고' value={formatCount(summary.multipleBusinessNoticeCount)} />
      <Fact
        label='늦은 순서를 가장 자주 받은 사업장'
        value={later === null ? NOTHING : businessName(later)}
        note={
          later === null
            ? undefined
            : `${formatCount(later.noticeCount)} 중 ${formatCount(later.laterCount)}이 두 번째 이후`
        }
      />
    </dl>
  );
}
