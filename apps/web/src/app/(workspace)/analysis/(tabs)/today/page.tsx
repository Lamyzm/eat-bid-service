/**
 * @module 책임: 심화 분석 오늘 수집 탭 route에서 오늘 새 공고·개찰 결과 첫 읽기를 Suspense 안에서 실행해 브라우저 캐시로 넘긴 뒤 화면을 조립한다.
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { intakeQueryKeys, listTodayIntakeFromServer } from '@/api/intake/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { TodayScreen } from '../_today/components/today-screen';
import { TodayScreenSkeleton } from '../_today/components/today-screen-skeleton';
import { loadToday } from './load-today';

export const metadata = constructMetadata({ title: '심화 분석 · 오늘 수집' });

async function TodayLoader() {
  // 주소·검색어를 읽지 않는 화면이라 빌드가 미리 그리려 한다. 오늘 수집은 수집 회차마다 바뀌는 관측이라 요청 시점으로 고정한다.
  await connection();
  const page = await loadToday(listTodayIntakeFromServer);
  const state = dehydrateServerReads(
    (['notices', 'results'] as const).map((kind) => ({
      queryKey: intakeQueryKeys.today(kind, null),
      data: { pages: [page[kind]], pageParams: [null] }
    }))
  );
  return (
    <HydrationBoundary state={state}>
      <TodayScreen notices={page.notices} results={page.results} />
    </HydrationBoundary>
  );
}

// 세션 쿠키를 읽는 첫 읽기는 Suspense 안 loader에서만 한다(ADR 0028).
export default function AnalysisTodayPage() {
  return (
    <Suspense fallback={<TodayScreenSkeleton />}>
      <TodayLoader />
    </Suspense>
  );
}
