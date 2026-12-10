/** @module 책임: 수집 모드 상세 route에서 경로의 숫자 ID로 모드 하나를 서버에서 읽고, Suspense 안에서 화면을 조립한다(#576). */
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { constructMetadata } from '@/shell/site/metadata';
import { getCollectionSourceFromServer } from '@/api/operator/server';
import { SourceScreen } from './_source/components/source-screen';
import { SourceScreenSkeleton } from './_components/source-screen-skeleton';

export const metadata = constructMetadata({ title: '수집 모드' });

type Props = PageProps<'/admin/collection/[collectionSourceId]'>;

async function SourceLoader({ params }: Props) {
  const { collectionSourceId } = await params;
  // 숫자가 아닌 경로는 요청 전에 없는 모드로 보낸다. 서버의 다른 400을 없는 모드로 덮지 않으려는 자리다.
  if (!/^[1-9][0-9]*$/u.test(collectionSourceId)) notFound();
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
