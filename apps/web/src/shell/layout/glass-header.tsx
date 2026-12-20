/**
 * @module 책임: 위 머리가 맨 위에서는 투명하고 화면을 내리면 유리로 붙도록, 문서 맨 위 1px 표지가 화면 밖으로 나갔는지 읽어 머리에
 * `data-scrolled`를 단다(PDR-0035 시안, #1171). 유리의 값과 전환은 workspace-layout.css가 소유한다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * 스크롤 이벤트 대신 IntersectionObserver로 맨 위 표지만 본다 — 스크롤 중에 주 스레드가 일하지 않고, 지원 하한 Chrome 109에서도 같다.
 * 스크롤 시간축(animation-timeline)은 끝나지 않는 animation이라 `document.getAnimations()`를 기다리는 코드가 멈춰 쓰지 않는다.
 * 첫 그림은 투명이고(서버가 그린 그대로), 스크롤된 채 다시 열린 화면은 표지가 처음 보고될 때 유리로 바뀐다.
 */
export function GlassHeader({ children }: { readonly children: React.ReactNode }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const target = sentinel.current;
    if (target === null) return;
    const observer = new IntersectionObserver(([entry]) => {
      setScrolled(entry !== undefined && !entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        ref={sentinel}
        aria-hidden
        data-slot='header-scroll-sentinel'
        className='pointer-events-none absolute inset-x-0 top-0 h-px'
      />
      <header
        data-slot='workspace-header'
        data-header-glass
        data-scrolled={scrolled ? 'true' : undefined}
        className='sticky top-0 z-30'
      >
        {children}
      </header>
    </>
  );
}
