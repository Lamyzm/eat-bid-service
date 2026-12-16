/**
 * @module 책임: 학교 상세 머리 — 학교 이름 제목, 대표 참가제한지역 한 줄, 오른쪽 사실 칸(지난 1년 공고·보통 참여·보통 기초금액) — 을 그린다.
 */
import { FactList } from '@/shared/ui/fact-list';

import type { SchoolHeading as SchoolHeadingView } from '../_utils/school-view';
import { SchoolTitle } from './school-frame';

export function SchoolHeading({ view }: { readonly view: SchoolHeadingView }) {
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-8 gap-y-3'>
      <div className='grid min-w-0 gap-1'>
        <SchoolTitle>{view.name}</SchoolTitle>
        {/* 주소가 아니다 — 학교 이름 바로 아래 지명만 두면 주소로 읽혀서 무엇의 지역인지 앞에 밝힌다. */}
        {view.areaText === null ? null : (
          <p className='text-table text-ink-3'>참가제한지역 {view.areaText}</p>
        )}
      </div>
      {view.facts.length === 0 ? null : (
        <FactList items={view.facts} className='tabular-nums md:justify-end' />
      )}
    </div>
  );
}
