/**
 * @module 책임: 이 학교 지난 1년 공고에 걸린 참가제한지역과 지역마다 공고 수를 공고 많은 순으로 그린다. 지역 상세 화면이 생기면 이름을
 * 그 화면 링크로 바꾼다.
 */
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';

import type { AreasView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export function EligibilityAreas({ view }: { readonly view: AreasView }) {
  return (
    <section
      aria-labelledby='school-areas-title'
      data-slot='school-areas'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-areas-title' className='text-label font-bold text-ink-1'>
          참가제한지역
        </h2>
        {view.kind === 'areas' && view.lines.length > 0 ? (
          <span className='text-table text-ink-3'>지난 1년 공고</span>
        ) : null}
      </div>
      {view.kind === 'failed' ? (
        <ReadFailure subject='참가제한지역' />
      ) : view.lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>지난 1년 공고가 없어요</p>
      ) : (
        <ul className='grid grid-cols-1'>
          {view.lines.map((line, index) => (
            <li
              key={line.key}
              className={`flex min-h-row items-center justify-between gap-3 px-1 text-table ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <span className='truncate font-semibold text-ink-1'>{line.name}</span>
              <span className='shrink-0 text-ink-1 tabular-nums'>
                공고 {formatCount(line.auctionCount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
