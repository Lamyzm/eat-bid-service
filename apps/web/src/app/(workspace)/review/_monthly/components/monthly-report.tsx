/**
 * @module 책임: 성적 화면 맨 위 월별 보고(PDR-0018, #1147)를 배치한다 — 결론 표지 줄, 사업장 여럿이면 요약 표와 펼친 사업장, 하나면 그
 * 사업장의 달별 표와 그 달 셈한 공고. 펼친 사업장은 이 화면 안의 보기 상태라 주소에 싣지 않는다. 폭에 따라 펼침이 표 안 아래(1366)·
 * 옆 판(1920)·옆 판 둘(2560)로 바뀐다(#744, `monthly-report.css`).
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { StatStrip } from '@/shared/ui/stat-strip';

import type { BusinessLine, MonthlyReportView } from '../utils/present-monthly-report';
import { BusinessLines } from './business-lines';
import { CountedNotices } from './counted-notices';
import { MonthLines } from './month-lines';
import './monthly-report.css';

const PANEL = 'grid min-w-0 content-start rounded-panel bg-panel shadow-panel';

function PanelTitle({ id, title, sub }: { id: string; title: string; sub?: string }) {
  return (
    <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-3.5 pb-2'>
      <h3 id={id} className='text-heading font-bold text-ink-1'>
        {title}
      </h3>
      {sub === undefined ? null : <p className='text-label text-ink-3'>{sub}</p>}
    </div>
  );
}

function Verdict({ view }: { readonly view: MonthlyReportView }) {
  return (
    <section
      aria-label='결론'
      data-slot='monthly-verdict'
      className='flex flex-wrap items-center gap-x-4 gap-y-3 rounded-panel bg-panel px-5 py-4 shadow-panel'
    >
      {/* 견줄 평소 방식 값이 있는 사업장이 없으면 표지 대신 이 말이다(PDR-0018 결정 5). */}
      <Badge variant='kit' className='h-7 rounded-chip px-2.5 text-label font-bold text-ink-1'>
        평소 방식 값 없음
      </Badge>
      <StatStrip
        className='w-fit grid-cols-[repeat(3,minmax(7rem,auto))]'
        items={[
          { term: '넣은 공고', detail: formatCount(view.placed) },
          { term: '셈한 공고', detail: formatCount(view.counted) },
          { term: '셈 밖', detail: formatCount(view.excluded) }
        ]}
      />
    </section>
  );
}

function evidenceText(view: MonthlyReportView): string {
  const base = '칸은 낙찰 건수, 아래 작은 글은 낙찰 금액이에요.';
  const reasons = view.exclusions.map((item) => `${item.word} ${formatCount(item.count)}`);
  const excluded =
    view.exclusions.length === 0
      ? ''
      : ` 셈 밖 ${formatCount(view.excluded)}은 ${reasons.join(', ')}이에요.`;
  // 다시 계산한 값이 없는 공고도 실제 낙찰은 센다(PDR-0034). 그 공고 수를 밝혀 두 열의 공고 수가 다른 까닭을 남긴다.
  const unvalued =
    view.withoutValue === 0
      ? ''
      : ` eatbid 값을 계산하지 못한 ${formatCount(view.withoutValue)}은 eatbid 값 칸에서 뺐어요.`;
  return `${base}${excluded}${unvalued}`;
}

function SidePanels({ business }: { readonly business: BusinessLine | null }) {
  if (business === null)
    return (
      <section className={`${PANEL} monthly-side monthly-months`} aria-label='사업장 달마다'>
        <p className='px-4 py-6 text-label text-ink-3'>
          펼치기를 누르면 그 사업장의 월별 표가 열려요.
        </p>
      </section>
    );
  return (
    <>
      <section
        aria-labelledby='monthly-months-title'
        className={`${PANEL} monthly-side monthly-months pb-2`}
      >
        <PanelTitle id='monthly-months-title' title={`${business.name} · 월별`} />
        <MonthLines business={business} />
      </section>
      <section
        aria-labelledby='monthly-notices-title'
        className={`${PANEL} monthly-side monthly-notices pb-2`}
      >
        <PanelTitle
          id='monthly-notices-title'
          title={`${business.name} · 셈한 공고 ${formatCount(business.notices.length)}`}
          sub='값은 모두 기초금액 대비 비율이에요'
        />
        <CountedNotices business={business} />
      </section>
    </>
  );
}

function firstOpen(view: MonthlyReportView): string | null {
  const counted = view.businesses.find((business) => business.counted > 0);
  return (counted ?? view.businesses[0])?.businessId ?? null;
}

export function MonthlyReport({ view }: { readonly view: MonthlyReportView }) {
  const [openId, setOpenId] = useState<string | null>(() => firstOpen(view));
  const monthText = view.title.replace(' 리포트', '');
  const only = view.businesses.length === 1 ? view.businesses[0] : undefined;
  if (only !== undefined)
    return (
      <div className='grid gap-3' data-slot='monthly-report'>
        <Verdict view={view} />
        <div className='monthly-single'>
          <section aria-labelledby='monthly-months-title' className={`${PANEL} pb-2`}>
            <PanelTitle
              id='monthly-months-title'
              title={`${only.name} · 월별`}
            />
            <MonthLines business={only} />
            <p className='px-4 pt-2 pb-2 text-table text-ink-3'>{evidenceText(view)}</p>
          </section>
          <section aria-labelledby='monthly-notices-title' className={`${PANEL} pb-2`}>
            <PanelTitle
              id='monthly-notices-title'
              title={`${monthText} 셈한 공고 ${formatCount(only.notices.length)}`}
              sub='값은 모두 기초금액 대비 비율이에요'
            />
            <CountedNotices business={only} />
          </section>
        </div>
      </div>
    );
  const open = view.businesses.find((business) => business.businessId === openId) ?? null;
  return (
    <div className='grid gap-3' data-slot='monthly-report'>
      <Verdict view={view} />
      <div className='monthly-layout'>
        <section
          aria-labelledby='monthly-summary-title'
          className={`${PANEL} monthly-summary pb-2`}
        >
          <PanelTitle
            id='monthly-summary-title'
            title={`사업장마다 ${monthText}`}
          />
          <BusinessLines
            view={view}
            openId={openId}
            onToggle={(id) => setOpenId((current) => (current === id ? null : id))}
          />
          <p className='px-4 pt-2 pb-2 text-table text-ink-3'>{evidenceText(view)}</p>
        </section>
        <SidePanels business={open} />
      </div>
    </div>
  );
}
