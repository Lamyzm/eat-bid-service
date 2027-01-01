/** @module 책임: 이용 신청을 받은 뒤의 로그인 칸 — 받았다는 말, 확장 설치와 홈으로 가는 단추, 지금 계정과 다른 계정으로 바꾸는 단추 — 를 그린다. */
import Link from 'next/link';

import { SwitchAccountButton } from '@/capabilities/account';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import '@/app/(auth)/login/_components/login-panel.css';
import './received-panel.css';

export function ReceivedPanel({ email }: { readonly email: string | null }) {
  return (
    <>
      <h1 className='login-title'>이용 신청을 받았어요</h1>
      <p className='login-lead'>담당자가 확인하면 이용권을 드려요.</p>
      {/* 확장이 중심 기능이라 설치가 첫째 단추다. 이용권이 나오기 전에도 설치할 수 있다(#1630). */}
      <div className='login-actions'>
        <Link href='/extension' className={cn(buttonVariants(), 'login-go')}>
          확장 설치하기
        </Link>
        <Link
          href={DASHBOARD_HOME_PATH}
          className={cn(buttonVariants({ variant: 'neutral' }), 'login-later')}
        >
          내 홈으로
        </Link>
      </div>
      <div className='login-note'>
        {email === null ? null : <p>{email}</p>}
        <SwitchAccountButton variant='link' className='login-switch' />
      </div>
    </>
  );
}
