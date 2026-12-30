/** @module 책임: 펼친 `월별 낙찰` 칸의 판 하나 — 제목과 두 사실, 월별·연도별과 값 방식 고르기, 열마다 막대와 숫자 — 를 잇는다. */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { MethodSegments } from '@/app/(workspace)/results/_components/method-segments';
import { ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { Segments } from '@/app/(workspace)/results/_components/segments';
import { WideFull, WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { useTrendCounts, useTrendSeries } from '../hooks/use-trend-series';
import type { TrendCounts, TrendUnit } from '../utils/trend-series';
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

/** 이 구간의 `eatbid 추천`이 어느 방식인지 받기 전에는 고른 기간의 단추를 보인다. */
function TrendMethods({ unit }: { readonly unit: TrendUnit }) {
  const state = useTrendSeries(unit);
  return <MethodSegments own={state.kind === 'ready' ? state.value.source.sole : undefined} />;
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

const NOTHING: TrendCounts = { entered: 0, won: 0, others: null };

function Facts({ unit }: { readonly unit: TrendUnit }) {
  const state = useTrendSeries(unit);
  const counted = useTrendCounts(unit);
  const recent = useTrendCounts('month');
  const { method, sole } = useMethod(state.kind === 'ready' ? state.value.source.sole : undefined);
  // 좁은 칸에서는 글이 다섯 줄까지 꺾인다. 아직 받지 못한 글은 줄 수가 비슷한 것을 숨겨 그려 아래의 단추와 그림이 밀리지 않게 한다. 연도별은 이미 받은 열두 달의
  // 글이고, 비교한 공고는 넣은 공고 전체의 건수다.
  const total = counted.kind === 'ready' ? counted.value : null;
  const { entered, won, others } = total ?? (recent.kind === 'ready' ? recent.value : NOTHING);
  const wins = state.kind === 'ready' ? state.value.methods[method] : null;
  const { compared, actual, replay } = wins ?? { compared: entered, actual: won, replay: won };
  const hiddenUntilRead = total === null ? 'invisible' : undefined;
  return (
    <p className='@container flex w-full flex-wrap gap-x-3'>
      <span className={hiddenUntilRead}>
        넣은 공고 전체에서 실제 낙찰 <b>{formatCount(won)}</b>
      </span>
      {others === null ? null : <span className={hiddenUntilRead}>{others}</span>}
      {/* 늘 제 줄에 서고, 줄을 바꾸는 자리는 글의 길이가 아니라 칸의 폭이 정한다. 자릿수가 바뀌거나 이름 옆에 작은 표시가 붙어도 줄 수가 그대로다.
          비교한 공고가 없으면 빈 줄로 남는다. */}
      <span className={cn('basis-full', wins === null && 'invisible')}>
        <span className='block @md:inline'>
          비교한 공고 {formatCount(compared)}에서 실제 낙찰 <b>{formatCount(actual)}</b>,
        </span>{' '}
        <span className='block @md:inline'>
          <MethodLabel method={method} sole={sole} /> <b>{formatCount(replay)}</b>
        </span>
      </span>
    </p>
  );
}
