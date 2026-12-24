/**
 * @module 책임: 공고 상세를 떠나는 꺾쇠의 목적지 판정을 소유한다. 앱 안에서 온 사람은 브라우저 기록으로 돌려보내 보던 주소 조건과 스크롤을
 * 남기고, 그 밖에는 링크 그대로 넣을 공고로 보낸다.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';

import { Icons } from '@/shared/ui/icons';

/**
 * `history.length`는 eaT·메신저에서 들어온 탭에서도 1보다 커 앱 밖으로 내보낸다. Navigation API의 `canGoBack`은 직전 기록이 같은 origin일
 * 때만 참이다. API가 없는 브라우저는 참이 아니므로 링크로 간다.
 */
function cameFromThisApp(): boolean {
  const { navigation } = window as { readonly navigation?: { readonly canGoBack?: boolean } };
  return navigation?.canGoBack === true;
}

export function AuctionBackLink() {
  const router = useRouter();
  const leaving = useRef(false);
  return (
    <Link
      href='/work'
      aria-label='돌아가기'
      onClick={(event) => {
        // 새 탭·새 창으로 여는 누름은 브라우저에 맡긴다.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!cameFromThisApp()) return;
        event.preventDefault();
        // 기록 이동은 비동기라 끝나기 전의 두 번째 누름도 같은 판정을 받아 두 칸 뒤(앱 밖일 수 있다)로 간다.
        if (leaving.current) return;
        leaving.current = true;
        window.addEventListener(
          'popstate',
          () => {
            leaving.current = false;
          },
          { once: true }
        );
        router.back();
      }}
      className='inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-press text-ink-1 transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
    >
      <Icons.chevronLeft aria-hidden className='size-5' />
    </Link>
  );
}
