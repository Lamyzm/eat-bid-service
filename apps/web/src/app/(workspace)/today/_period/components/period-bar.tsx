/**
 * @module 책임: 결과 화면의 기간 막대(하루·달 고르개, 앞뒤 옮기기, 기간 제목, 값 단위 한 줄)와 하루 보기의 지난 14일 칸을 그린다.
 * 기간을 바꾸면 주소가 바뀌고 서버가 그 기간을 다시 그린다 — 장부 12달을 브라우저에 싣지 않으려는 것이다.
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import type { PeriodView } from '../utils/present-period';

const SEGMENT =
  'inline-flex h-10 min-w-16 items-center justify-center rounded-chip px-4 text-body font-semibold text-ink-2 hover:text-ink-1 aria-[current=true]:bg-panel aria-[current=true]:font-bold aria-[current=true]:text-ink-1';

const STEP =
  'grid size-10 place-items-center rounded-control border border-line bg-panel text-ink-1 hover:bg-press';

function Step({
  href,
  label,
  icon
}: {
  readonly href: PeriodView['prev'];
  readonly label: string;
  readonly icon: 'left' | 'right';
}) {
  const Icon = icon === 'left' ? Icons.chevronLeft : Icons.chevronRight;
  if (href === null)
    return (
      <span
        aria-hidden
        className={cn(STEP, 'border-transparent bg-transparent text-line hover:bg-transparent')}
      >
        <Icon className='size-5' />
      </span>
    );
  return (
    <Link href={href} aria-label={label} className={STEP}>
      <Icon aria-hidden className='size-5' />
    </Link>
  );
}

export function PeriodBar({ period }: { readonly period: PeriodView }) {
  return (
    <div data-slot='period-bar' className='flex flex-wrap items-center gap-x-5 gap-y-3'>
      <nav aria-label='보는 단위' className='flex rounded-control bg-line p-1'>
        <Link
          href={period.dayHref}
          aria-current={period.unit === 'day' ? 'true' : undefined}
          className={SEGMENT}
        >
          하루
        </Link>
        <Link
          href={period.monthHref}
          aria-current={period.unit === 'month' ? 'true' : undefined}
          className={SEGMENT}
        >
          달
        </Link>
      </nav>
      <div className='flex items-center gap-1.5'>
        <Step href={period.prev} label={period.unit === 'day' ? '전날' : '전달'} icon='left' />
        <h2 className='min-w-44 text-center text-title font-bold tabular-nums'>{period.label}</h2>
        <Step
          href={period.next}
          label={period.unit === 'day' ? '다음 날' : '다음 달'}
          icon='right'
        />
      </div>
      <p className='ml-auto text-label text-ink-2'>값은 모두 기초금액 대비 %</p>
    </div>
  );
}

export function DayStrip({ period }: { readonly period: PeriodView }) {
  if (period.days === null) return null;
  return (
    <nav aria-label='지난 14일' data-slot='day-strip'>
      <ul className='grid grid-cols-7 gap-1.5 lg:grid-cols-14'>
        {period.days.map((cell) => (
          <li key={cell.day}>
            <Link
              href={cell.href}
              aria-current={cell.selected ? 'true' : undefined}
              aria-label={`${cell.dayText} ${cell.weekday}요일 개찰 ${formatCount(cell.count)}`}
              className={cn(
                'group grid h-16 content-center justify-items-center gap-0.5 rounded-control border border-transparent bg-panel hover:border-line aria-[current=true]:border-brand aria-[current=true]:bg-brand',
                cell.count === 0 && 'border-line bg-transparent'
              )}
            >
              <span
                className={cn(
                  'text-label font-semibold text-ink-1 tabular-nums group-aria-[current=true]:text-on-brand',
                  cell.count === 0 && 'text-ink-3'
                )}
              >
                {cell.today ? '오늘' : cell.dayText}
                {cell.today ? null : (
                  <span className='ml-0.5 font-medium text-ink-3 group-aria-[current=true]:text-on-brand'>
                    {cell.weekday}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  'text-label font-medium text-ink-2 tabular-nums group-aria-[current=true]:text-on-brand',
                  cell.count === 0 && 'text-ink-3'
                )}
              >
                {cell.count === 0 ? '없음' : formatCount(cell.count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
