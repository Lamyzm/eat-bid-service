/**
 * @module 책임: 링크를 받은 사람이 로그인 없이 여는 업체 한 곳의 투찰 기록 `/r/[token]`을 조립한다(ADR 0163, #1737).
 *
 * 받는 사람이 누구인지 모르는 화면이라 로그인 입구가 있는 공개 머리와 업무 셸을 두르지 않는다. 기록은 서버가 모두 그리고, 브라우저로 보내는 코드에는 이 화면의
 * 것이 없다.
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';

import { getFirmRecordFromServer } from '@/api/firm-records/server';
import { constructMetadata } from '@/shell/site/metadata';

import { ClosedRecord } from './_components/closed-record';
import { RecordScreen } from './_components/record-screen';
import { RecordScreenSkeleton } from './_components/record-screen-skeleton';
import { recordShareText } from './_record/utils/share-text';

type Props = PageProps<'/r/[token]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const read = await getFirmRecordFromServer((await params).token);
  return read.kind === 'closed'
    ? constructMetadata({ title: '투찰 기록' })
    : constructMetadata({ ...recordShareText(read.response), image: {} });
}

async function RecordLoader({ params }: Props) {
  const read = await getFirmRecordFromServer((await params).token);
  return read.kind === 'closed' ? <ClosedRecord /> : <RecordScreen response={read.response} />;
}

export default function FirmRecordPage(props: Props) {
  return (
    <Suspense fallback={<RecordScreenSkeleton />}>
      <RecordLoader {...props} />
    </Suspense>
  );
}
