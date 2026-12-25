/**
 * @module 책임: 로그인과 이용 신청 상태의 오류 화면이 서는 자리 — 본문 landmark와 처음으로 나가는 로고 — 를 소유한다. 두 route에는 위 머리가 없어 오류가
 * 나면 `다시 시도` 말고 나갈 길이 없기 때문이다. 오류의 글과 단추는 공용 경계가 그린다.
 */
'use client';

import type { ComponentProps } from 'react';

import { PageErrorBoundary } from '@/shared/ui/page-failure';
import { BrandLink } from '@/shell/layout/brand-link';

export function LoginError(props: ComponentProps<typeof PageErrorBoundary>) {
  return (
    <div className='flex min-h-svh flex-col'>
      <header className='px-4 pt-4'>
        <BrandLink to='landing' />
      </header>
      <main id='main-content' className='grid flex-1 place-items-center'>
        <PageErrorBoundary {...props} />
      </main>
    </div>
  );
}
