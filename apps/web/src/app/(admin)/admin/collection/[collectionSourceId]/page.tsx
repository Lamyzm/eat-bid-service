/** @module 책임: 수집 모드 상세 route에서 경로의 숫자 ID로 모드 하나를 서버에서 읽고, Suspense 안에서 화면을 조립한다(#576). */
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getCollectionSourceFromServer } from '@/api/operator/server';
import { SourceScreen } from './_source/components/source-screen';
import { SourceScreenSkeleton } from './_components/source-screen-skeleton';

type Props = PageProps<'/admin/collection/[collectionSourceId]'>;

async function SourceLoader({ params }: Props) {
  const { collectionSourceId } = await params;
  const initial = await getCollectionSourceFromServer(collectionSourceId);
  if (initial.kind === 'not-found') notFound();
  return <SourceScreen collectionSourceId={collectionSourceId} initial={initial} />;
}

export default function CollectionSourcePage(props: Props) {
  return (
    <Suspense fallback={<SourceScreenSkeleton />}>
      <SourceLoader {...props} />
    </Suspense>
  );
}
