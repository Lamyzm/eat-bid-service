/** @module 책임: 자리 route에서 주소의 고객과 지역을 읽고 첫 자료를 서버에서 읽어, Suspense 안에서 자리 화면을 조립한다. */
import { notFound } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';

import { SeatsScreen } from './_components/seats-screen';
import { SeatsScreenSkeleton } from './_components/seats-screen-skeleton';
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
    <SeatsScreen
      // 다른 고객을 고르고 다시 들어오면 찾던 글과 연 칸을 이어받지 않는다.
      key={`${customer ?? ''}/${area ?? ''}`}
      initial={load.initial}
      customer={load.customer}
      initialQuery={load.initialQuery}
    />
  );
}

export default function SeatsPage(props: Props) {
  return (
    <Suspense fallback={<SeatsScreenSkeleton />}>
      <SeatsLoader {...props} />
    </Suspense>
  );
}
