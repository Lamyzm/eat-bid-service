/**
 * @module 책임: 이미 보낸 옛 사용 설명서 링크(`/guide`, `/guide#번호`)를 새 도움말 글로 잇는다(#1713). 아직 옮기지 않은 번호로 열었을 때만 설명서를 보인다. `#` 뒤는 서버가
 * 받지 못해 브라우저에서 옮기므로, 그 전에는 설명서를 감춰 떴다 바뀌지 않게 한다.
 */
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

import { HELP_PATH, movedGuideRoute } from '@/routing/help';

import './moved-guide.css';

export function MovedGuide({ children }: { readonly children: ReactNode }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 처음 연 주소로만 정한다. 설명서 안에서 앞 번호로 넘기는 사람은 그대로 둔다.
    const route = movedGuideRoute(window.location.hash);
    if (route === null) box.current?.setAttribute('data-stays', '');
    else router.replace(route);
  }, [router]);
  return (
    <div ref={box} data-slot='moved-guide'>
      <Link href={HELP_PATH} prefetch={false} data-slot='moved-guide-link'>
        도움말
      </Link>
      {children}
    </div>
  );
}
