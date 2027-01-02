/** @module 책임: 통화 route 오류에서 내부 정보를 숨기고, 전화할 곳으로 돌아갈 길과 다시 읽는 단추를 통화 화면과 같은 틀에 그린다(#1693). */
'use client';

import Link from 'next/link';

import { CALL_LIST_ROUTE } from '@/routing/admin';
import { buttonVariants } from '@/shared/ui/button';
import { RouteFailure } from '@/shared/ui/route-failure';

import { CallFrame } from './_components/call-frame';

const TITLE_ID = 'call-title-error';

export default function CallError({ retry }: { readonly retry: () => void }) {
  return (
    <CallFrame
      titleId={TITLE_ID}
      bar={
        <>
          {/* 이 화면에는 운영 메뉴가 없어 돌아갈 길을 여기에 둔다. */}
          <Link href={CALL_LIST_ROUTE} className={buttonVariants({ variant: 'outline' })}>
            전화할 곳으로
          </Link>
          <h1 id={TITLE_ID} className='text-stat-name font-extrabold tracking-tight'>
            통화
          </h1>
        </>
      }
    >
      <RouteFailure subject='통화' retry={retry} />
    </CallFrame>
  );
}
