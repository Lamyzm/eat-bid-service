/**
 * @module 책임: 위 머리 한 줄(로고·메뉴 넷·계정 자리)의 배치와 높이를 소유한다. 본문과 같은 폭·여백 안에 서서 로고의 왼쪽 끝과
 * 화면 제목의 왼쪽 끝이 같은 세로줄에 선다.
 */
import Link from 'next/link';

import { LinkNav } from './main-menu';
import { mainMenu, operatorMenu } from './nav-config';

interface TopBarProps {
  /** 세션을 읽는 계정 자리다. shell은 endpoint를 읽지 않으므로 상위 layout이 넣는다. */
  readonly account?: React.ReactNode;
  /**
   * 운영자 메뉴를 감싸는 문이다. 메뉴의 모양과 자리는 머리가 소유하고, 운영자인지는 세션을 읽는 쪽이 답한다 — 머리는 세션을 모른다.
   * 문이 없으면 운영자 메뉴를 그리지 않는다.
   */
  readonly operatorGate?: (menu: React.ReactNode) => React.ReactNode;
}

/**
 * 머리는 화면을 내려도 위에 붙어 있다. 그 높이는 `--workspace-header-height`가 소유하고, 아래 sticky 자리들이 같은 값을 읽는다
 * (workspace-layout.css).
 */
export function TopBar({ account, operatorGate }: TopBarProps) {
  return (
    <header
      data-slot='workspace-header'
      className='sticky top-0 z-30 border-b border-line bg-panel'
    >
      {/* 로고 글자는 토큰 제목 크기(24px)라 시안(22px)보다 6px 넓다. 로고와 메뉴 사이를 40이 아니라 34로 두어 메뉴가 시안과
          같은 자리에 서게 한다(#305 인수 기준). */}
      <div
        data-slot='workspace-header-inner'
        className='flex h-full items-center gap-8.5 px-4 sm:px-8'
      >
        <Link
          href='/'
          aria-label='eatbid 처음으로'
          className='pressable flex shrink-0 items-center gap-2 text-title font-extrabold tracking-tight text-ink-1'
        >
          <span aria-hidden className='size-6.5 rounded-chip bg-brand' />
          eatbid
        </Link>
        <div className='flex min-w-0 items-center overflow-x-auto'>
          <LinkNav label='주 메뉴' items={mainMenu} variant='menu' />
          {operatorGate?.(
            <span data-slot='workspace-operator-menu' className='contents'>
              <span aria-hidden className='mx-2 h-6 w-px shrink-0 bg-line' />
              <LinkNav label='운영 메뉴' items={operatorMenu} variant='menu' />
            </span>
          )}
        </div>
        <div data-slot='workspace-account' className='ms-auto flex shrink-0 items-center'>
          {account}
        </div>
      </div>
    </header>
  );
}
