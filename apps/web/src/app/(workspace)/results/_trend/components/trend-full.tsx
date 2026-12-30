/** @module 책임: 펼친 `월별 낙찰` 칸의 판 하나 — 제목과 두 사실, 월별·연도별과 값 방식 고르기, 열마다 막대와 숫자 — 를 잇는다. */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';

import { MethodSegments } from '@/app/(workspace)/results/_components/method-segments';
import { ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { Segments } from '@/app/(workspace)/results/_components/segments';
import { WideFull, WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { othersNote } from '@/app/(workspace)/results/_utils/results';
import { useTrendSeries } from '../hooks/use-trend-series';
import type { TrendUnit } from '../utils/trend-series';
import { ReportLink } from './report-link';
import { TrendTable } from './trend-table';

const UNITS = [
  { value: 'month', label: '월별' },
  { value: 'year', label: '연도별' }
] as const;

export default function TrendFull() {
  const { period } = usePeriod();
  const [unit, setUnit] = useState<TrendUnit>(period.kind === 'month' ? 'month' : 'year');
  // 자료를 읽는 세 조각만 단위마다 새로 세운다. 앞 단위의 숫자가 섞이지 않고, 방금 누른 단추는 초점을 잃지 않는다.
  return (
    <WideFull layout='solo'>
      <WidePanel
        corner='always'
        title={
          <span className='flex flex-wrap items-center gap-x-3'>
            {unit === 'month' ? '월별 낙찰' : '연도별 낙찰'}
            <TrendReport key={unit} unit={unit} />
          </span>
        }
        facts={<Facts key={unit} unit={unit} />}
        tools={
          <>
            <Segments label='묶는 단위' options={UNITS} value={unit} onPick={setUnit} />
            <TrendMethods key={unit} unit={unit} />
          </>
        }
      >
        <Sheet key={unit} unit={unit} />
      </WidePanel>
    </WideFull>
  );
}

/** 방식 단추는 이 구간의 `eatbid 추천`이 어느 방식인지 받은 뒤에 보인다. 넷인 때의 폭을 지켜 옆 단추가 움직이지 않는다. */
function TrendMethods({ unit }: { readonly unit: TrendUnit }) {
  const state = useTrendSeries(unit);
  return (
    <div className='flex min-w-60 justify-end max-sm:justify-start'>
      {state.kind === 'ready' ? <MethodSegments own={state.value.source.sole} /> : null}
    </div>
  );
}

function TrendReport({ unit }: { readonly unit: TrendUnit }) {
  const state = useTrendSeries(unit);
  return <ReportLink reported={state.kind === 'ready' ? state.value.reported : null} />;
}

function Sheet({ unit }: { readonly unit: TrendUnit }) {
  return (
    <ReadSheet state={useTrendSeries(unit)} subject='낙찰 건수'>
      {(series) => <TrendTable series={series} />}
    </ReadSheet>
  );
}

function Facts({ unit }: { readonly unit: TrendUnit }) {
  const state = useTrendSeries(unit);
  const { method, sole } = useMethod(state.kind === 'ready' ? state.value.source.sole : null);
  // 받는 동안에도 한 줄 높이를 지켜 아래 그림이 밀리지 않는다.
  if (state.kind !== 'ready') return <span className='min-h-lh' />;
  const { won, replay, columns } = state.value;
  const others = othersNote(columns.map(({ figures }) => figures));
  return (
    <p className='flex flex-wrap gap-x-3'>
      <span>
        넣은 공고 전체에서 실제 낙찰 <b>{formatCount(won)}</b>
      </span>
      {replay === null ? null : (
        <span>
          eatbid 값이 있는 {formatCount(replay.compared)}에서{' '}
          <MethodLabel method={method} sole={sole} /> <b>{formatCount(replay.won[method])}</b>
        </span>
      )}
      {others === null ? null : <span>{others}</span>}
    </p>
  );
}
