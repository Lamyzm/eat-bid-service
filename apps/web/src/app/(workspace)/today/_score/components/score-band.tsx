/**
 * @module 책임: 결과 화면 위 "최근 3개월 성적" 띠를 그린다 — 사업장마다 결론 표지, 견준 공고 수(분모), eatbid 값과 내 값의
 * 낙찰 수 막대. 같은 집 사업장을 더하지 않고 사업장마다 따로 둔다(기획서 §9 결과). 석 달 내내 eatbid 값이 없었으면 eatbid 값 막대
 * 자리에 0건 대신 그 까닭을 둔다(#438).
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { VerdictMark } from '@/entities/auction-ledger/components/verdict-mark';
import { SCORE_NO_VALUE_WORD } from '@/entities/auction-ledger/utils/ledger-score-words';

import type { BusinessScore, ScoreView } from '../utils/present-score';

function Bar({
  label,
  count,
  max,
  tone,
  noValue = null
}: {
  readonly label: string;
  readonly count: number;
  readonly max: number;
  readonly tone: 'mine' | 'ours';
  /** 값이 없던 까닭이다. 있으면 막대와 수 대신 이 말을 둔다. */
  readonly noValue?: string | null;
}) {
  return (
    <div className='grid grid-cols-[9.5rem_minmax(0,1fr)_4rem] items-center gap-3.5'>
      <span
        className={cn(
          'text-label font-semibold',
          tone === 'ours' ? 'text-brand-strong' : 'text-ink-2'
        )}
      >
        {label}
      </span>
      {noValue === null ? (
        <BarFill count={count} max={max} tone={tone} />
      ) : (
        <span className='col-span-2 text-end text-body font-semibold text-ink-2'>{noValue}</span>
      )}
    </div>
  );
}

function BarFill({
  count,
  max,
  tone
}: {
  readonly count: number;
  readonly max: number;
  readonly tone: 'mine' | 'ours';
}) {
  return (
    <>
      <span aria-hidden className='h-3 overflow-hidden rounded-full bg-press'>
        <span
          className={cn('block h-full rounded-full', tone === 'ours' ? 'bg-brand' : 'bg-ink-3')}
          style={{ width: `${(count / max) * 100}%` }}
        />
      </span>
      <span
        className={cn(
          'text-end text-title font-bold tabular-nums',
          count === 0 ? 'text-ink-2' : tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
        )}
      >
        {formatCount(count)}
      </span>
    </>
  );
}

/**
 * 막대 묶음 머리다. 견준 공고 수가 두 막대의 분모다. 유찰·결과 모름은 섞였을 때만 뺀 수를 붙인다(#310 인수 기준). 값이 그달 전에
 * 계산해 둔 것이라는 뜻은 화면마다 쓰지 않고 성적 화면 한 곳에 둔다(ui-words.md).
 */
function compareHead(score: BusinessScore): string {
  const parts = [`낙찰 · ${formatCount(score.compared)} 중`];
  if (score.failedExcluded > 0) parts.push(`유찰 ${formatCount(score.failedExcluded)} 제외`);
  if (score.unknownExcluded > 0) parts.push(`결과 모름 ${formatCount(score.unknownExcluded)} 제외`);
  return parts.join(' · ');
}

function BusinessColumn({ score }: { readonly score: BusinessScore }) {
  const max = Math.max(score.mine, score.ours, 1);
  return (
    <section
      aria-labelledby={`score-${score.businessId}`}
      data-slot='score-business'
      className='grid content-start gap-1.5 sm:[&:nth-child(even)]:border-l sm:[&:nth-child(even)]:border-line sm:[&:nth-child(even)]:pl-8 sm:[&:nth-child(odd)]:pr-8'
    >
      <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2'>
        <div className='flex flex-wrap items-center gap-2.5'>
          <h3 id={`score-${score.businessId}`} className='text-body font-bold'>
            {score.name}
          </h3>
          <VerdictMark verdict={score.verdict} />
        </div>
        {/* 3개월에 넣은 전체 수를 여기 적으면 아래 막대 머리의 분모와 다른 수가 나란히 선다. 링크는 수 없이 둔다. */}
        <Link
          href={`/review?business=${score.businessId}`}
          className='inline-flex items-center gap-0.5 rounded-chip py-1.5 pr-1 pl-2.5 text-label font-semibold text-ink-2 hover:bg-press'
        >
          성적 보기
          <Icons.chevronRight aria-hidden className='size-5 text-ink-3' />
        </Link>
      </div>
      <p className='text-label text-ink-2 tabular-nums'>{compareHead(score)}</p>
      <Bar
        label='eatbid 값'
        count={score.ours}
        max={max}
        tone='ours'
        noValue={score.noValue === null ? null : SCORE_NO_VALUE_WORD[score.noValue]}
      />
      <Bar label='내 값' count={score.mine} max={max} tone='mine' />
    </section>
  );
}

export function ScoreBand({ view }: { readonly view: ScoreView }) {
  return (
    <section
      aria-labelledby='score-title'
      data-slot='score-band'
      className='grid gap-3 rounded-panel bg-card px-7 py-4'
    >
      <div className='flex flex-wrap items-baseline gap-x-3'>
        <h2 id='score-title' className='text-title font-bold'>
          최근 3개월 성적
        </h2>
        <p className='text-label text-ink-2'>{view.rangeText}</p>
      </div>
      <div className='grid gap-y-5 sm:grid-cols-2'>
        {view.businesses.map((score) => (
          <BusinessColumn key={score.businessId} score={score} />
        ))}
      </div>
    </section>
  );
}
