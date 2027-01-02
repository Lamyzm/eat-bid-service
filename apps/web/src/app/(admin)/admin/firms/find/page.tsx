/** @module 책임: 업체 찾기 route다. 목록은 커서 브라우저가 직접 읽으므로 서버는 같은 틀의 뼈대까지만 그린다(#1676). */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';

import { FindScreen } from './_components/find-screen';
import { FindScreenSkeleton } from './_components/find-screen-skeleton';

export const metadata = constructMetadata({ title: '업체 찾기' });

export default function FirmFindPage() {
  return (
    <Suspense fallback={<FindScreenSkeleton />}>
      <NuqsAdapter>
        <FindScreen />
      </NuqsAdapter>
    </Suspense>
  );
}
