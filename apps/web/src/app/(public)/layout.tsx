/**
 * @module 책임: 로그인 없이 읽는 공개 화면(이용약관·개인정보처리방침·도움말)을 로고와 `로그인` 입구만 있는 공개 셸에 연결한다.
 *
 * 도움말은 로그인이 막힌 사람이 읽는 곳이라 머리에 로그인 입구가 있어야 한다(onboarding spec §1.4). 세션을 읽지 않고 링크만 둔다 —
 * 이미 로그인한 사람은 `/login`이 하던 화면으로 돌려보내므로, 머리에서 판정하려고 정적 화면을 요청마다 그리지 않는다.
 */
import Link from 'next/link';

import { PublicShell } from '@/shell/layout/public-shell';

export default function PublicLayout({ children }: { readonly children: React.ReactNode }) {
  return (
    <PublicShell
      headerExtra={
        <Link
          href='/login'
          className='pressable ms-auto inline-flex min-h-11 items-center rounded-control px-3 text-label font-semibold text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50'
        >
          로그인
        </Link>
      }
    >
      {children}
    </PublicShell>
  );
}
