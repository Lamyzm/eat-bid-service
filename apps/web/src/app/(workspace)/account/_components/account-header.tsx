/**
 * @module 책임: 내 계정의 머리 줄 — 제목, 보던 화면으로 돌아가는 링크, 오른쪽의 준비 단계 — 을 그린다. 판·뼈대·시작하기·실패 화면이 같은 줄을 써서 제목이
 * 움직이지 않는다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { isAuctionReturn, returnRoute } from '@/shell/auth/return-path';

export function AccountHeader({
  returnPath,
  steps
}: {
  /** 서버가 이미 같은 앱 상대 경로로 좁힌 값이다. 없으면 돌아갈 곳을 만들지 않는다. */
  readonly returnPath?: string;
  readonly steps?: ReactNode;
}) {
  return (
    <header className='flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 pb-3 lg:h-14 lg:flex-nowrap'>
      <h1 className='flex h-10 items-center text-title font-extrabold text-ink-1'>내 계정</h1>
      {returnPath === undefined ? null : (
        // 뜻이 이동이라 링크다. 설정을 마쳤는지와 상관없이 언제든 돌아갈 수 있어야 한다.
        <Link
          href={returnRoute(returnPath)}
          className={buttonVariants({ variant: 'neutral', size: 'sm' })}
        >
          <Icons.chevronLeft aria-hidden />
          {isAuctionReturn(returnPath) ? '공고로 돌아가기' : '돌아가기'}
        </Link>
      )}
      {steps}
    </header>
  );
}
