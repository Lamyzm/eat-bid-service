/**
 * @module 책임: 학교 상세 머리의 꺾쇠(`‹`) 목적지 판정을 소유한다. 앱 안에서 온 사람은 브라우저 기록으로 돌려보내 보던 화면의 조건과 스크롤을
 * 남기고, 그 밖(새 탭·바깥 링크)에서는 링크 그대로 넣을 공고로 보낸다. 공고 상세 꺾쇠와 달리 이 화면 안에서 쌓인
 * 기록을 건너뛰지 않고 한 칸만 돌아간다. route 사사 파일은 서로 import하지 못해, 셋(공고·학교·업체 상세)을 `shared/ui`로 올리는 일은 별도 변경으로 남긴다(#1110 후속).
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';

import { Icons } from '@/shared/ui/icons';

/** Navigation API의 `canGoBack`은 직전 기록이 같은 origin일 때만 참이다. API가 없는 브라우저는 링크로 간다. */
function cameFromThisApp(): boolean {
  const { navigation } = window as { readonly navigation?: { readonly canGoBack?: boolean } };
  return navigation?.canGoBack === true;
}

export function SchoolBackLink() {
  const router = useRouter();
  const leaving = useRef(false);
  return (
    <Link
      href='/work'
      aria-label='돌아가기'
      data-slot='school-back'
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!cameFromThisApp()) return;
        event.preventDefault();
        // 기록 이동은 비동기라 끝나기 전의 두 번째 누름이 두 칸 뒤(앱 밖일 수 있다)로 가지 않게 막는다.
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
      className='-ml-1.5 inline-flex size-7 shrink-0 items-center justify-center rounded-chip text-ink-2 hover:bg-press hover:text-ink-1 md:absolute md:top-1/2 md:-left-8 md:ml-0 md:-translate-y-1/2'
    >
      <Icons.chevronLeft aria-hidden className='size-4' />
    </Link>
  );
}
