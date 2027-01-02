/**
 * @module 책임: 이미 보낸 옛 도움말 링크(`/help#이름`)를 새 글로 잇는다(#1713). `#` 뒤는 서버가 받지 못해 브라우저에서 옮긴다. 옮겨지기 전에는 첫 화면 대신 그 글로 가는 링크
 * 하나가 보인다.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

import { movedHelpRoute } from '@/routing/help';

import './moved-help.css';

/** 첫 그림 전에는 `shared/lib/named-view.ts`가, 붙은 뒤에는 이 부품이 다는 표지다. 표지가 있으면 CSS가 첫 화면을 감추고 그 링크만 보인다. */
const MARK = 'data-named';

export interface MovedName {
  /** 옛 주소의 `#` 뒤에 있던 이름이다. */
  readonly name: string;
  readonly title: string;
  readonly href: NonNullable<ReturnType<typeof movedHelpRoute>>;
}

export function MovedHelp({
  names,
  children
}: {
  readonly names: readonly MovedName[];
  readonly children: ReactNode;
}) {
  const router = useRouter();
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = list.current;
    const unmark = () => nav?.querySelector(`[${MARK}]`)?.removeAttribute(MARK);
    const move = () => {
      const route = movedHelpRoute(window.location.hash);
      unmark();
      if (route === null) return;
      nav?.querySelector(window.location.hash)?.setAttribute(MARK, '');
      router.replace(route);
    };
    move();
    // 이미 연 도움말의 주소 끝을 바꿔도 같은 글로 간다.
    window.addEventListener('hashchange', move);
    return () => {
      window.removeEventListener('hashchange', move);
      // 새 글로 넘어간 뒤 다시 도움말 첫 화면을 열면 링크가 아니라 첫 화면이 보여야 한다.
      unmark();
    };
  }, [router]);
  return (
    <>
      <nav ref={list} data-slot='moved-help' aria-label='옮긴 글'>
        {names.map(({ name, title, href }) => (
          <Link
            key={name}
            id={name}
            href={href}
            prefetch={false}
            data-named-view=''
            suppressHydrationWarning
          >
            {title}
          </Link>
        ))}
      </nav>
      <div data-slot='moved-rest'>{children}</div>
    </>
  );
}
