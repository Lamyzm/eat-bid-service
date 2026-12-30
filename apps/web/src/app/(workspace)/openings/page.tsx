/**
 * @module 책임: 전국 개찰(`/openings`)의 첫 읽기 — 개찰일 목록과 내 개찰일, 사업장, 수집 표지 — 를 브라우저 캐시로 넘기고 화면을 세운다. 하루 본문은 볼 날을 정한
 * 브라우저가 받는다.
 */
import { systemClock } from '@eatbid/domain';
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getCurrentSessionFromServer,
  listMyBusinessesFromServer,
  listMyOpeningDaysFromServer,
  myBusinessesCacheKey,
  myOpeningDayQueryKeys
} from '@/api/account/server';
import { getIntakeMarksFromServer, intakeQueryKeys } from '@/api/intake/server';
import { listOpeningDaysFromServer, openingDayQueryKeys } from '@/api/opening-days/server';
import { ForbiddenNotice } from '@/capabilities/account';
import { ReadFailure } from '@/shared/ui/empty-state';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { OpeningsFrame } from './_components/openings-frame';
import { OpeningsProvider } from './_components/openings-provider';
import { OpeningsScreen } from './_components/openings-screen';
import { OpeningsSkeleton } from './_components/openings-skeleton';
import { PlainHeading } from './_components/plain-heading';
import { landingDay } from './_utils/opening-dates';
import { openingsSearchParsers } from './_utils/openings-search';
import { loadOpenings, type OpeningsLoad } from './load-openings';

export const metadata = constructMetadata({ title: '전국 개찰' });

type Props = PageProps<'/openings'>;
const loadSearch = createLoader(openingsSearchParsers);

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부른다. */
function hydrationOf({ owner, businessIds, reads }: Extract<OpeningsLoad, { kind: 'ready' }>) {
  return dehydrateServerReads(
    [
      { queryKey: openingDayQueryKeys.list(), data: reads.dates },
      { queryKey: myOpeningDayQueryKeys.list(owner, businessIds), data: reads.myDates },
      { queryKey: myBusinessesCacheKey(owner), data: reads.businesses },
      { queryKey: intakeQueryKeys.marks(), data: reads.marks }
    ].filter((entry) => entry.data !== null)
  );
}

async function OpeningsLoader({ searchParams }: Props) {
  const { biz } = await loadSearch(searchParams);
  const load = await loadOpenings({
    businessIds: biz,
    readDates: listOpeningDaysFromServer,
    readMyDates: listMyOpeningDaysFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readSession: getCurrentSessionFromServer,
    readMarks: getIntakeMarksFromServer
  });
  switch (load.kind) {
    case 'forbidden':
      return (
        <OpeningsFrame heading={<PlainHeading />}>
          <ForbiddenNotice />
        </OpeningsFrame>
      );
    case 'failed':
      return (
        <OpeningsFrame heading={<PlainHeading />}>
          <ReadFailure subject='개찰 결과' />
        </OpeningsFrame>
      );
    case 'ready': {
      const now = systemClock.now();
      const today = now.toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString();
      const { dates } = load.reads;
      // 브라우저에 남은 앞 목록은 새 목록이 들어오기 전의 첫 그리기에 쓰이므로, 여는 날은 방금 읽은 목록으로 정한다.
      const landing = dates === null ? null : landingDay(dates.days, today);
      return (
        <HydrationBoundary state={hydrationOf(load)}>
          <NuqsAdapter>
            {/* 떠난 화면은 숨어 있을 뿐이라, 새로 들어왔을 때 처음 여는 날을 다시 정하려면 새 화면이어야 한다. 뒤로 가면 받아 둔 응답을 써 key가 같고 보던 화면이 남는다. 다른 화면이 `router.refresh()`로 받아 둔 응답을 버린 뒤에는 새로 들어온 것과 같다. */}
            <OpeningsProvider key={now.toString()} value={{ owner: load.owner, today, landing }}>
              <OpeningsScreen />
            </OpeningsProvider>
          </NuqsAdapter>
        </HydrationBoundary>
      );
    }
  }
}

export default function OpeningsPage(props: Props) {
  return (
    <Suspense fallback={<OpeningsSkeleton />}>
      <OpeningsLoader {...props} />
    </Suspense>
  );
}
