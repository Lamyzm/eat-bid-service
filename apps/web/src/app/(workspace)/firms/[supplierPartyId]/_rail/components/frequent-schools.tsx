/**
 * @module 책임: 오른쪽 열 `자주 넣은 학교` 판 — 이 범위에서 넣은 공고 많은 학교 다섯(학교 상세 링크, `표에서 보기`, 넣은 공고·낙찰·마지막 날) — 을
 * 그린다. `표에서 보기`는 넣은 공고 표를 그 학교로 거르고 표로 초점을 옮긴다(시안 core9 firm).
 */
'use client';

import Link from 'next/link';

import type { SchoolLineView } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';
import { useSchoolFilter } from '@/app/(workspace)/firms/[supplierPartyId]/_bids/hooks/use-school-filter';

/** 넣은 공고 표 판의 제목이다. 거른 뒤 그리로 스크롤하고 초점을 옮겨, 누른 결과가 화면 밖에서 조용히 바뀌지 않게 한다. */
function goToTable() {
  // 판이 머리 높이만큼 띄워 두었다(scroll-margin). 판을 맞추고 초점은 제목에 둔다.
  document.querySelector('[data-slot="firm-bids"]')?.scrollIntoView({ block: 'start' });
  document.getElementById('firm-bids-title')?.focus({ preventScroll: true });
}

export function FrequentSchools({ lines }: { readonly lines: readonly SchoolLineView[] }) {
  const [, setSchool] = useSchoolFilter();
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
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 px-1 py-2 text-table ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <Link
                href={line.href}
                className='truncate font-semibold text-ink-1 underline-offset-4 hover:underline focus-visible:underline'
              >
                {line.name}
              </Link>
              <button
                type='button'
                aria-label={`${line.name} 넣은 공고를 표에서 보기`}
                onClick={() => {
                  void setSchool(line.organizationId).then(goToTable);
                }}
                className='rounded-chip font-semibold text-brand-strong underline-offset-4 hover:underline focus-visible:underline'
              >
                표에서 보기
              </button>
              <span className='col-span-2 text-ink-3 tabular-nums'>{line.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
