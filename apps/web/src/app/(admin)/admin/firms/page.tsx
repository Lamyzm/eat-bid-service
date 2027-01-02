/** @module 책임: 전화할 곳 route다. 담은 업체와 맡은 사람은 자주 바뀌어 브라우저가 직접 읽으므로 서버는 같은 틀의 뼈대까지만 그린다(#1689). */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';

import { CallListScreen } from './_components/call-list-screen';
import { CallListScreenSkeleton } from './_components/call-list-skeleton';

export const metadata = constructMetadata({ title: '전화할 곳' });

export default function CallListPage() {
  return (
    <Suspense fallback={<CallListScreenSkeleton />}>
      <NuqsAdapter>
        <CallListScreen />
      </NuqsAdapter>
    </Suspense>
  );
}
