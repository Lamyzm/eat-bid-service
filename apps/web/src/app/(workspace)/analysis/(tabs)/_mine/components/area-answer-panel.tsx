/**
 * @module 책임: 고른 지역 판의 첫 덩이(제목과 `지역 상세 ›`·답 숫자·요약 칸·분포 그림·기준 한 줄)를 그린다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Card } from '@/shared/ui/card';
import { ClearChartExpand } from '@/shared/ui/plot/chart-expand';
import { StatStrip } from '@/shared/ui/stat-strip';

import { AREA_CHART_EXPAND_KEEP } from '../utils/chart-expand-keep';
import type { AreaPaneView } from '../utils/present-area-pane';
import { AreaDistributionSlot } from './area-distribution-slot';

export function AreaAnswerPanel({ pane }: { readonly pane: AreaPaneView }) {
  return (
    <Card variant='kit' className='mine-a gap-5 p-5'>
      <div className='flex items-start justify-between gap-4'>
        <div className='min-w-0'>
          {/* 판 안에서 기간을 바꿔 그림이 빠지면 판이 사라지고 초점이 이 제목으로 온다(`ClearChartExpand`). */}
          <h2
            id='area-pane-title'
            tabIndex={-1}
            className='text-heading font-bold text-ink-1 outline-none'
          >
            {pane.title}
          </h2>
          <p className='text-table text-ink-3'>{pane.subtitle}</p>
        </div>
        {/* 같은 지역의 달마다·학교·낙찰 업체는 지역 상세가 맡는다(core9 판 머리 오른쪽). */}
        <Link
          href={pane.detailHref}
          className='shrink-0 text-table font-medium text-ink-2 hover:text-brand-strong hover:underline'
        >
          지역 상세<span aria-hidden='true'> ›</span>
          <span className='sr-only'> {pane.title}</span>
        </Link>
      </div>
      <div className='flex flex-col gap-1'>
        <h3 className='text-table font-medium text-ink-3'>
          낙찰 값 가운데 · 하한선보다
          {pane.answerSample === null ? null : (
            <b className='font-semibold text-ink-1'> · {pane.answerSample}</b>
          )}
        </h3>
        <AnswerNumber value={pane.answer} />
      </div>
      <StatStrip
        items={pane.stats.map((stat) => ({
          term: stat.term,
          detail: <AreaFigure figure={stat.detail} />
        }))}
      />
      <Distribution pane={pane} />
      {pane.basis === null ? null : (
        <p className='text-table text-ink-3'>{pane.basis} · 출처 eaT 개찰 결과</p>
      )}
    </Card>
  );
}

function Distribution({ pane }: { readonly pane: AreaPaneView }) {
  switch (pane.distribution.kind) {
    case 'chart':
      return <AreaDistributionSlot title={pane.title} view={pane.distribution.view} />;
    // 그림이 빠진 자리에서는 주소의 크게 보기 열림을 지운다 — 판 안에서 기간을 바꿔 그림이 빠져도 다음에 저절로 열리지 않는다.
    case 'too-few':
      return (
        <>
          <ClearChartExpand keep={AREA_CHART_EXPAND_KEEP} focusId='area-pane-title' />
          <p className='text-table text-ink-3'>{pane.distribution.reason}</p>
        </>
      );
    case 'unread':
      return (
        <>
          <ClearChartExpand keep={AREA_CHART_EXPAND_KEEP} focusId='area-pane-title' />
          <p className='text-table text-ink-3'>
            {customerStateCopy('cell.read-failed', { subject: '그림' }).title}
          </p>
        </>
      );
  }
}
