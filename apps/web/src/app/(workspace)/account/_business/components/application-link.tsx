/** @module 책임: 방금 사업장을 등록했고 이용권이 아직 없는 사람을 이용 신청 상태 화면으로 잇는다. 이용권이 있거나 아직 모르면 아무것도 그리지 않는다. */
'use client';

import Link from 'next/link';

import { buttonVariants } from '@/shared/ui/button';

import { useReadiness } from '@/app/(workspace)/account/_hooks/use-account-reads';

export function ApplicationLink() {
  const readiness = useReadiness();
  if (readiness.kind !== 'ready' || readiness.value.pass.state !== 'none') return null;
  return (
    <Link
      href='/login/received'
      className={buttonVariants({
        variant: 'neutral',
        size: 'sm',
        className: 'self-start'
      })}
    >
      신청 상태 보기
    </Link>
  );
}
