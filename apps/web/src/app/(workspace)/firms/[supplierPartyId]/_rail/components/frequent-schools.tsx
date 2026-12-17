/**
 * @module 책임: 오른쪽 열 `자주 넣은 학교` 판 — 이 범위에서 넣은 공고 많은 학교 다섯(학교 상세 링크, 넣은 공고·낙찰 수) — 을 그린다.
 */
import Link from 'next/link';

import type { SchoolLineView } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

export function FrequentSchools({ lines }: { readonly lines: readonly SchoolLineView[] }) {
  return (
    <section
      aria-labelledby='firm-schools-title'
      data-slot='firm-schools'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='firm-schools-title' className='text-label font-bold text-ink-1'>
          자주 넣은 학교
        </h2>
        <span className='text-table text-ink-3'>넣은 공고 많은 순</span>
      </div>
      {lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>이 범위에 넣은 학교가 없어요</p>
      ) : (
        <ul className='grid grid-cols-1'>
          {lines.map((line, index) => (
            <li
              key={line.key}
              className={`grid gap-0.5 px-1 py-2 text-table ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <Link
                href={line.href}
                className='truncate font-semibold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
              >
                {line.name}
              </Link>
              <span className='text-ink-3 tabular-nums'>{line.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
