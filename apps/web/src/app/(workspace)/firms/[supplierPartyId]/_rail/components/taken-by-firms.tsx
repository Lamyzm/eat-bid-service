/**
 * @module 책임: 오른쪽 열 `이 업체가 넣은 공고를 가져간 업체` 판 — 낙찰 많은 업체 다섯(업체 실명 링크, 내 사업장은 표지), 낙찰 수 — 을 그린다.
 */
import Link from 'next/link';

import { Badge } from '@/shared/ui/badge';

import type { WinnerLineView } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';

export function TakenByFirms({ lines }: { readonly lines: readonly WinnerLineView[] }) {
  return (
    <section
      aria-labelledby='firm-winners-title'
      data-slot='firm-winners'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <h2 id='firm-winners-title' className='text-label font-bold text-ink-1'>
        이 업체가 넣은 공고를 가져간 업체
      </h2>
      {lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>다른 업체가 가져간 공고가 없어요</p>
      ) : (
        <ul className='grid grid-cols-1'>
          {lines.map((line, index) => (
            <li
              key={line.key}
              className={`flex min-h-row items-center justify-between gap-3 px-1 text-table ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <span className='flex min-w-0 items-center gap-1.5'>
                {line.href === null ? (
                  <span className='truncate font-semibold text-ink-1'>{line.name}</span>
                ) : (
                  <Link
                    href={line.href}
                    className='truncate font-semibold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
                  >
                    {line.name}
                  </Link>
                )}
                {line.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
              </span>
              <span className='shrink-0 text-ink-1 tabular-nums'>{line.countText}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
