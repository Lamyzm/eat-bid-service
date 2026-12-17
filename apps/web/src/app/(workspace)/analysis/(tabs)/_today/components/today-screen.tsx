/**
 * @module 책임: 심화 분석 오늘 수집 탭을 조립한다 — 머리 줄(탭)과 오늘 수집 판. 판의 읽기·상태는 `TodayBoard`가 맡는다.
 */
import type { IntakeTodayV1Response } from '@/api/intake';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import { TodayBoard } from './today-board';
import './today-screen.css';

export function TodayScreen({
  notices,
  results
}: {
  readonly notices: IntakeTodayV1Response;
  readonly results: IntakeTodayV1Response;
}) {
  return (
    <>
      <AnalysisHead current='today' />
      <TodayBoard notices={notices} results={results} />
    </>
  );
}
