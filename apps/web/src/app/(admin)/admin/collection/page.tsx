/** @module 책임: 수집 관제 보드 route에서 첫 보드를 서버에서 읽고, Suspense 안에서 화면을 조립한다(#576). */
import { Suspense } from 'react';

import { getCollectionBoardFromServer } from '@/api/operator/server';
import { CollectionScreen } from './_board/components/collection-screen';
import { CollectionScreenSkeleton } from './_components/collection-screen-skeleton';

async function CollectionLoader() {
  return <CollectionScreen initial={await getCollectionBoardFromServer()} />;
}

export default function CollectionPage() {
  return (
    <Suspense fallback={<CollectionScreenSkeleton />}>
      <CollectionLoader />
    </Suspense>
  );
}
