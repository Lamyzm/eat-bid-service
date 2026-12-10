/** @module 책임: 수집 관제 보드 route에서 첫 보드를 서버에서 읽고, Suspense 안에서 화면을 조립한다(#576). */
import { connection } from 'next/server';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';
import { getCollectionBoardFromServer } from '@/api/operator/server';
import { CollectionScreen } from './_board/components/collection-screen';
import { CollectionScreenSkeleton } from './_components/collection-screen-skeleton';

export const metadata = constructMetadata({ title: '수집' });

async function CollectionLoader() {
  // 주소·검색어를 읽지 않는 화면이라 빌드가 미리 그리려 한다. 운영자가 보는 원장 관측이라 요청 시점으로 고정한다.
  await connection();
  return <CollectionScreen initial={await getCollectionBoardFromServer()} />;
}

export default function CollectionPage() {
  return (
    <Suspense fallback={<CollectionScreenSkeleton />}>
      <CollectionLoader />
    </Suspense>
  );
}
