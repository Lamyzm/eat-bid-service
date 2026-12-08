/**
 * @module 책임: 학교 화면 맨 위 칸 넷(지난 12달 공고, 평균 참여, 고른 사업장의 내 값 낙찰·하한미달)을 라벨과 숫자, 분모 한 줄로 그린다.
 * 넣은 공고가 없는 사업장은 내 값 두 칸 대신 `넣은 공고 0건` 한 칸이다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

import type { SchoolSummaryView } from '../utils/present-school-summary';

function Cell({
  label,
  value,
  sub,
  tone = 'plain',
  slot
}: {
  readonly label: ReactNode;
  readonly value: string;
  readonly sub: string | null;
  readonly tone?: 'plain' | 'danger';
  readonly slot: string;
}) {
  return (
    <div
      data-slot={slot}
      className='grid content-start gap-1 border-line px-6 py-1 not-first:border-l'
    >
      <dt className='truncate text-label font-semibold text-ink-2'>{label}</dt>
      <dd
        className={cn(
          'text-title font-bold tabular-nums',
          tone === 'danger' ? 'text-danger' : 'text-ink-1'
        )}
      >
        {value}
      </dd>
      {sub === null ? null : <dd className='text-label text-ink-2 tabular-nums'>{sub}</dd>}
    </div>
  );
}

export function SchoolSummary({ view }: { readonly view: SchoolSummaryView }) {
  const { own, participation } = view;
  return (
    <section
      aria-label='지난 12달 요약'
      data-slot='school-summary'
      className='rounded-panel bg-card py-5'
    >
      <dl className='grid grid-cols-4'>
        <Cell
          slot='school-notice-count'
          label='지난 12달 공고'
          value={formatCount(view.noticeCount)}
          sub={view.windowText}
        />
        <Cell
          slot='school-participation'
          label='평균 참여'
          value={participation === null ? '–' : formatCount(participation.average, '곳')}
          sub={
            participation === null
              ? null
              : `공고 ${formatCount(view.noticeCount)} · 합 ${groupDigits(participation.total)}곳`
          }
        />
        {own.submitted === 0 ? (
          <Cell
            slot='school-own-submitted'
            label={`넣은 공고 · ${own.name}`}
            value={formatCount(0)}
            sub={null}
          />
        ) : (
          <>
            <Cell
              slot='school-own-won'
              label={`내 값 낙찰 · ${own.name}`}
              value={formatCount(own.won)}
              sub={`넣은 공고 ${formatCount(own.submitted)} 중`}
            />
            <Cell
              slot='school-own-below'
              label={`하한미달 · ${own.name}`}
              value={formatCount(own.below)}
              sub={`넣은 공고 ${formatCount(own.submitted)} 중`}
              tone={own.below > 0 ? 'danger' : 'plain'}
            />
          </>
        )}
      </dl>
    </section>
  );
}
