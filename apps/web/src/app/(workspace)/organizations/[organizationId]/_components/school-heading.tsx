/**
 * @module 책임: 학교 상세 머리 — 꺾쇠와 학교 이름 제목, 대표 참가제한지역과 `지도에서 보기`, 오른쪽 사실 두 쌍(하한율·공고 / 보통 참여·
 * 기초금액 가운데) — 을 그린다. 사실은 지난 공고 조건(주소의 기간·하한율)을 따라 그림·표와 같은 공고를 센다(시안 core9 school).
 */
'use client';

import { Icons } from '@/shared/ui/icons';

import { usePastConditions } from '../_past/hooks/use-past-conditions';
import { filterPast } from '../_past/utils/filter-past';
import { headingFacts } from '../_past/utils/heading-facts';
import type { PastView, SchoolHeading as SchoolHeadingView } from '../_utils/school-view';
import { SchoolBackLink } from './school-back-link';
import { SchoolTitle } from './school-frame';

function Facts({ past }: { readonly past: PastView }) {
  const { conditions } = usePastConditions(past);
  const pairs = headingFacts(past, conditions, filterPast(past, conditions));
  return (
    <dl data-slot='school-facts' className='flex flex-wrap gap-y-1 text-table tabular-nums'>
      {pairs.map((pair, index) => (
        // dl 안 묶음은 div 한 겹이어야 해서 쌍 둘의 dt·dd를 한 div에 바로 둔다.
        <div
          key={pair[0].term}
          className={`grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 ${index === 0 ? 'pr-4' : 'border-l border-line px-4 last:pr-0'}`}
        >
          {pair.flatMap((fact) => [
            <dt key={`${fact.term}-t`} className='text-ink-3'>
              {fact.term}
            </dt>,
            <dd key={`${fact.term}-d`} className='font-medium text-ink-1'>
              {fact.detail}
            </dd>
          ])}
        </div>
      ))}
    </dl>
  );
}

export function SchoolHeading({
  view,
  past
}: {
  readonly view: SchoolHeadingView;
  readonly past: PastView;
}) {
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-8 gap-y-3'>
      <div className='grid min-w-0 gap-0.5'>
        <div className='relative flex min-w-0 items-center gap-1'>
          <SchoolBackLink />
          <SchoolTitle>{view.name}</SchoolTitle>
        </div>
        <p className='flex flex-wrap items-center gap-x-3 gap-y-1 text-table text-ink-3'>
          {/* 주소가 아니다 — 기관 주소를 아직 받지 않아, 무엇의 지역인지 앞에 밝힌다. */}
          {view.areaText === null ? null : <span>참가제한지역 {view.areaText}</span>}
          <a
            href={view.mapHref}
            target='_blank'
            rel='noopener noreferrer'
            aria-label='지도에서 보기, 새 창으로 열림'
            className='inline-flex items-center gap-0.5 font-semibold text-brand-strong hover:underline'
          >
            지도에서 보기
            <Icons.externalLink aria-hidden className='size-3' />
          </a>
        </p>
      </div>
      <Facts past={past} />
    </div>
  );
}
