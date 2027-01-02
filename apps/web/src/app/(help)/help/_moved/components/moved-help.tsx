/**
 * @module 책임: 이미 보낸 옛 도움말 링크(`/help#이름`)를 새 글로 잇는다(#1713). `#` 뒤는 서버가 받지 못해 브라우저에서 옮긴다. 옮겨지기 전에는 첫 화면 대신 그 글로 가는 링크
 * 하나가 보인다 — 숨길지는 CSS가 `:target`으로 정하므로 첫 화면이 떴다 바뀌지 않는다.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { movedHelpRoute } from '@/routing/help';

import './moved-help.css';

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
  useEffect(() => {
    const move = () => {
      const route = movedHelpRoute(window.location.hash);
      if (route !== null) router.replace(route);
    };
    move();
    // 이미 연 도움말의 주소 끝을 바꿔도 같은 글로 간다.
    window.addEventListener('hashchange', move);
    return () => window.removeEventListener('hashchange', move);
  }, [router]);
  return (
    <>
      <nav data-slot='moved-help' aria-label='옮긴 글'>
        {names.map(({ name, title, href }) => (
          <Link key={name} id={name} href={href} prefetch={false}>
            {title}
          </Link>
        ))}
      </nav>
      <div data-slot='moved-rest'>{children}</div>
    </>
  );
}
