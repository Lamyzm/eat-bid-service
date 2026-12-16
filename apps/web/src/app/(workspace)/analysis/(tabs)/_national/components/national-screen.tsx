/**
 * @module 책임: 전국 탭을 조립한다 — 머리 줄(탭·기간), 전국 공고 머리 판, 지도·시도·시군구(·넓은 창 순위) 판. 칸의 자리는 판 꼴 CSS가 정한다.
 */
import { ANALYSIS_PERIOD_LABEL } from '@/shared/lib/analysis-search';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import { PeriodFilter } from '@/app/(workspace)/analysis/(tabs)/_components/period-filter';
import type { NationalPage } from '../utils/present-national';
import { NationalBoard } from './national-board';
import { NationalHead } from './national-head';
import './national-screen.css';

export function NationalScreen({ page }: { readonly page: NationalPage }) {
  return (
    <>
      <AnalysisHead
        current='national'
        tools={<PeriodFilter current={page.period} counts={page.periodCounts} unit='공고' />}
      />
      <div className='national-frame'>
        <div className='national-board'>
          <NationalHead view={page.view} periodLabel={ANALYSIS_PERIOD_LABEL[page.period]} />
          <NationalBoard view={page.view} preferredSidoId={page.preferredSidoId} />
        </div>
      </div>
    </>
  );
}
