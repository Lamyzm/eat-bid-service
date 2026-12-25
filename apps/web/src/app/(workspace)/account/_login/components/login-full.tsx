/** @module 책임: 펼친 로그인과 연락처 칸 — 왼쪽 연락받을 번호 폼, 오른쪽 로그인 계정·화면 모드·약관·로그아웃 — 을 그린다. */
'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { useSignOut } from '@/capabilities/account';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Skeleton } from '@/shared/ui/skeleton';

import { PhoneForm } from '@/app/(workspace)/account/_components/phone-form';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { useContactPhone } from '@/app/(workspace)/account/_hooks/use-contact-phone';
import { ThemeModeSwitch } from './theme-mode-switch';

const LEGAL_LINK =
  'rounded-focus font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid';

export default function LoginFull() {
  const { accountLabel } = useAccountScope();
  const { signOut, pending } = useSignOut();
  return (
    <TileFull>
      <TileSide description='입금 방법과 이용 시작 안내는 이 번호로 드릴게요'>
        <div className='mt-3'>
          <SavedPhone />
        </div>
      </TileSide>
      <TileSheet title='로그인 계정'>
        <dl className='mx-2.5'>
          <Fact name='구글 계정'>{accountLabel ?? '–'}</Fact>
          <Fact name='화면 모드'>
            <ThemeModeSwitch />
          </Fact>
          <Fact name='약관과 개인정보'>
            <span className='flex flex-wrap justify-end gap-x-4 gap-y-1'>
              <Link href='/terms' className={LEGAL_LINK}>
                이용약관
              </Link>
              <Link href='/privacy' className={LEGAL_LINK}>
                개인정보처리방침
              </Link>
            </span>
          </Fact>
        </dl>
        <LoadingButton
          type='button'
          variant='neutral'
          className='mx-2.5 mt-5'
          loading={pending}
          loadingLabel='로그아웃하는 중…'
          onClick={() => void signOut()}
        >
          로그아웃
        </LoadingButton>
      </TileSheet>
    </TileFull>
  );
}

function SavedPhone() {
  const phone = useContactPhone();
  switch (phone.kind) {
    case 'pending':
      return <Skeleton className='h-32 w-full max-w-sm bg-tile-track' />;
    case 'failed':
      return (
        // 실패 덩이는 흰 판이라 칸의 글자색을 물려받으면 보이지 않는다.
        <div className='text-ink-1'>
          <ReadFailure subject='연락받을 번호' onRetry={phone.retry} />
        </div>
      );
    case 'ready':
      return <PhoneForm savedPhone={phone.value.phoneNumber} />;
  }
}

function Fact({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div className='flex min-h-15 items-center justify-between gap-4 border-b border-line py-2 text-control'>
      <dt className='shrink-0 font-semibold text-ink-2'>{name}</dt>
      <dd className='min-w-0 text-right font-bold wrap-anywhere'>{children}</dd>
    </div>
  );
}
