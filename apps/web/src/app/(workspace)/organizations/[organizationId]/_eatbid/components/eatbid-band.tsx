/**
 * @module 책임: 학교 화면 맨 아래 eatbid 값 띠를 그린다 — 사업장마다 이 학교 지난 12달 eatbid 값 낙찰 수와 내 값 낙찰 수, 각 분모.
 * 넣은 공고가 없는 사업장만 있으면 `넣은 공고 없음` 한 줄이다.
 */
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import type { EatbidBandLine } from '../utils/present-eatbid-band';

function Count({
  label,
  won,
  sub,
  brand
}: {
  readonly label: string;
  readonly won: number;
  readonly sub: string;
  readonly brand: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-baseline gap-3 rounded-control px-4 py-2.5',
        brand && 'bg-brand-weak/50'
      )}
    >
      <span className={cn('text-label font-semibold', brand ? 'text-brand-strong' : 'text-ink-2')}>
        {label}
      </span>
      <span
        className={cn(
          'font-bold tabular-nums',
          won === 0 ? 'text-body text-ink-2' : 'text-title',
          won > 0 && brand && 'text-brand-strong'
        )}
      >
        {formatCount(won)}
      </span>
      <span className='text-label text-ink-2 tabular-nums'>{sub}</span>
    </div>
  );
}

export function EatbidBand({
  lines,
  windowText
}: {
  readonly lines: readonly EatbidBandLine[];
  readonly windowText: string;
}) {
  const bid = lines.filter((line) => line.submitted > 0);
  return (
    <section
      aria-labelledby='school-eatbid-title'
      data-slot='school-eatbid'
      className='grid gap-3 rounded-panel bg-card px-7 py-5'
    >
      <div className='flex flex-wrap items-baseline gap-x-3'>
        <h2 id='school-eatbid-title' className='text-body font-bold text-brand-strong'>
          eatbid 값
        </h2>
        <p className='text-label text-ink-2 tabular-nums'>이 학교 낙찰 · {windowText}</p>
      </div>
      {bid.length === 0 ? (
        <p className='text-body text-ink-2'>넣은 공고 없음</p>
      ) : (
        <ul className='grid gap-2'>
          {bid.map((line) => (
            <li
              key={line.name}
              className='grid grid-cols-[minmax(0,12rem)_1fr_1fr] items-center gap-3'
            >
              <span className='truncate text-body font-semibold'>{line.name}</span>
              <Count
                brand
                label='eatbid 값 낙찰'
                won={line.eatbidWon}
                sub={`값 있는 공고 ${formatCount(line.valued)} 중`}
              />
              <Count
                brand={false}
                label='내 값 낙찰'
                won={line.ownWon}
                sub={`넣은 공고 ${formatCount(line.submitted)} 중`}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
