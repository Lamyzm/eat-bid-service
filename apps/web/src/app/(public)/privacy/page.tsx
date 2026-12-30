/**
 * @module 책임: eatbid 사이트와 크롬 확장의 개인정보처리방침을 로그인 없이 읽히는 공개 화면 하나로 연다(ADR 0079 결정 6, #486).
 *
 * 세션·제품 데이터를 읽지 않으며 로그인 게이트는 `proxy.ts`의 열린 화면 목록이 연다. 시행일이 되면 배포 없이 새 방침으로 바뀌어야 해서
 * 본문은 빌드 때 굳히지 않고 요청한 날(서울)의 방침을 그린다(#1469).
 */
import { systemClock } from '@eatbid/domain';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';
import { constructMetadata } from '@/shell/site/metadata';

import { POLICY_HEADING_ID, PolicyHeading } from './_components/policy-heading';
import { PolicyOnDate } from './_components/policy-on-date';

export const metadata = constructMetadata({
  title: '개인정보처리방침',
  description: 'eatbid 사이트와 크롬 확장이 처리하는 개인정보, 보유 기간, 위탁과 국외 이전',
  path: '/privacy'
});

async function PolicyToday() {
  await connection();
  return <PolicyOnDate now={systemClock.now()} />;
}

/** 본문이 오기 전에 바닥글이 위로 올라왔다가 밀려나지 않도록 창 높이만큼 자리를 잡는다. */
function PolicyPending() {
  return (
    <>
      <PolicyHeading title='개인정보처리방침' dates={<Skeleton className='h-5 w-40' />} />
      <div className='grid min-h-dvh content-start gap-3'>
        <Skeleton className='h-5 w-full' />
        <Skeleton className='h-5 w-full' />
        <Skeleton className='h-5 w-2/3' />
      </div>
    </>
  );
}

export default function PrivacyPage() {
  return (
    <PageFrame width='narrow' labelledBy={POLICY_HEADING_ID} slot='privacy'>
      <Suspense fallback={<PolicyPending />}>
        <PolicyToday />
      </Suspense>
    </PageFrame>
  );
}
