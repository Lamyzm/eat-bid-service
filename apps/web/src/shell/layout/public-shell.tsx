/**
 * @module 책임: 로그인 없이 읽는 공개 화면(약관·방침)에 로고만 있는 위 머리와 바닥글을 둘러 업무 셸과 같은 폭·여백으로 세운다.
 *
 * 공개 화면은 세션을 읽지 않으므로 업무 메뉴·계정 자리를 두지 않는다. 메뉴를 누르면 로그인으로 튕기는 링크를 보이지 않기 위해서다.
 * 랜딩(#478)처럼 같은 쪽 안의 자리로 가는 메뉴와 로그인 입구가 필요한 화면은 `headerExtra`로 로고 옆에 넣는다.
 * 폭은 업무 화면과 같은 규칙(위 머리 안쪽은 모든 화면 한 폭, 틀·바닥글은 꼴 문법, screen-system §4)이 기본이고, 창 폭 띠가 구역을 묶는 랜딩만
 * `width='landing'`으로 머리·틀·바닥글을 더 좁은 한 폭에 세운다.
 */
import type { ReactNode } from 'react';

import { BrandLink } from './brand-link';
import { SiteFooter } from './site-footer';
import './workspace-layout.css';

export function PublicShell({
  children,
  headerExtra,
  footerNote,
  introLink = true,
  width = 'page'
}: {
  readonly children: ReactNode;
  /** 로고 오른쪽에 서는 머리 내용이다. 없으면 로고만 둔다. */
  readonly headerExtra?: ReactNode;
  /** 바닥글 마지막 줄 앞에 둘 한 줄이다. */
  readonly footerNote?: ReactNode;
  /** 바닥글에 랜딩으로 가는 `eatbid 소개`를 둘지다. 랜딩만 끈다(#1269). */
  readonly introLink?: boolean;
  /**
   * 머리·화면 틀·바닥글이 멈추는 폭이다. `page`는 업무 화면과 같은 규칙(머리 안쪽은 한 폭이고 틀은 꼴대로 선다)이고,
   * `landing`은 구역마다 창 폭 바탕 띠가 있는 랜딩만 쓰는 더 좁은 한 폭(1280)이다(screen-system §4).
   */
  readonly width?: 'page' | 'landing';
}) {
  return (
    <div
      data-workspace-shell
      data-shell-width={width}
      className='flex min-h-dvh flex-col bg-background'
    >
      <a
        href='#main-content'
        className='sr-only rounded-control bg-panel px-3 py-2 text-label font-semibold focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:ring-2 focus:ring-ring'
      >
        본문으로 건너뛰기
      </a>
      {/* 머리는 위에 붙는다. 긴 글(약관·랜딩)을 내려 읽다가도 로고와 메뉴로 바로 돌아가게 하려는 것이다. */}
      <header
        data-slot='workspace-header'
        className='sticky top-0 z-30 border-b border-line bg-panel'
      >
        <div
          data-slot='workspace-header-inner'
          className='flex h-full items-center gap-6 lg:gap-10'
        >
          <BrandLink to='landing' />
          {headerExtra}
        </div>
      </header>
      <main
        id='main-content'
        tabIndex={-1}
        className='flex-1 scroll-mt-16 outline-none [&_[id]]:scroll-mt-16'
      >
        {children}
      </main>
      <SiteFooter note={footerNote} introLink={introLink} />
    </div>
  );
}
