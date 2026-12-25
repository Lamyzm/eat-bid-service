/**
 * @module 책임: 공고 상세를 떠나는 꺾쇠다. 앱 안에서 온 사람은 브라우저 기록으로 들어온 화면에 돌려보내 보던 주소 조건과 스크롤을 남기고, 기록이 없으면 이 탭을 연
 * 화면이나 넣을 공고로 보낸다. 몇 칸 뒤인지는 `back-target`이 센다.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';

import { Icons } from '@/shared/ui/icons';

import { openedFrom, stepsBack } from '../_utils/back-target';

/** TypeScript 5.9의 DOM 타입에 Navigation API가 아직 없어 쓰는 만큼만 적는다. */
interface NavigationWindow {
  readonly navigation?: {
    readonly currentEntry: { readonly index: number } | null;
    readonly entries: () => readonly { readonly url: string | null }[];
  };
}

/**
 * `history.length`는 eaT·메신저에서 들어온 탭에서도 1보다 커 앱 밖으로 내보낸다. Navigation API의 기록은 같은 origin이 이어진 것만 준다.
 */
function stepsToEntrance(navigation: NonNullable<NavigationWindow['navigation']>): number | null {
  return stepsBack(
    navigation.entries().map(({ url }) => url),
    navigation.currentEntry?.index ?? -1
  );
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
        const { navigation } = window as NavigationWindow;
        // 이 API가 없으면 앞 기록이 있는지 알 수 없다. 이 탭을 연 화면으로 보내면 방금 보던 화면을 건너뛸 수 있어 링크대로 둔다.
        if (navigation === undefined) return;
        const steps = stepsToEntrance(navigation);
        if (steps === null) {
          const opener = openedFrom(document.referrer, window.location.origin);
          if (opener === null) return;
          event.preventDefault();
          router.push(opener);
          return;
        }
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
        window.history.go(-steps);
      }}
      className='inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-press text-ink-1 transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
    >
      <Icons.chevronLeft aria-hidden className='size-5' />
    </Link>
  );
}
