/** @module 책임: 자리 route에서 주소의 고객과 지역을 읽고 첫 자료를 서버에서 읽어, Suspense 안에서 자리 화면을 조립한다. */
import { HydrationBoundary } from '@tanstack/react-query';
import { notFound } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import { operatorQueryKeys } from '@/api/operator/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { SeatsScreen } from './_components/seats-screen';
import { SeatsScreenSkeleton } from './_components/seats-screen-skeleton';
import { UNPLACED_QUERY } from './_unplaced/utils/present-unplaced';
import { seatSearchParsers } from './_utils/seat-search';
import { loadSeats } from './load-seats';

export const metadata = constructMetadata({ title: '자리' });

type Props = PageProps<'/admin/seats'>;
const loadSearch = createLoader(seatSearchParsers);

async function SeatsLoader({ searchParams }: Props) {
  const { customer, area } = await loadSearch(searchParams);
  const load = await loadSeats({ workspaceId: customer, areaCodeValueId: area });
  if (load.kind === 'customer-not-found') notFound();
  return (
    // 고객을 고르면 화면은 그대로 두고 주소만 바뀐다. 그때마다 서버가 새로 읽은 두 답을 캐시에 넣어야 오래 열어 둔 표와 띠가 옛 내용으로 남지 않는다.
    <HydrationBoundary
      state={dehydrateServerReads(
        [
          { queryKey: operatorQueryKeys.seatBoard(), data: load.initial },
          { queryKey: operatorQueryKeys.customerList(UNPLACED_QUERY), data: load.unplaced }
        ].filter((entry) => entry.data !== null)
      )}
    >
      <SeatsScreen
        initial={load.initial}
        customer={load.customer}
        initialQuery={load.initialQuery}
      />
    </HydrationBoundary>
  );
}

export default function SeatsPage(props: Props) {
  return (
    <Suspense fallback={<SeatsScreenSkeleton />}>
      <SeatsLoader {...props} />
    </Suspense>
  );
}
