/**
 * @module 책임: 위 머리 한 줄(로고·메뉴 넷·검색 자리·계정 자리)의 배치와 높이를 소유한다. 본문과 같은 폭·여백 안에 서서 로고의 왼쪽 끝과
 * 화면 제목의 왼쪽 끝이 같은 세로줄에 선다.
 */
import { cn } from '@/shared/lib/cn';

import { BrandLink } from './brand-link';
import { LinkNav } from './main-menu';
import { mainMenu, operatorMenu } from './nav-config';

interface TopBarProps {
  /** 세션을 읽는 계정 자리다. shell은 endpoint를 읽지 않으므로 상위 layout이 넣는다. */
  readonly account?: React.ReactNode;
  /**
   * 머리 검색 자리다(#321). 검색은 공고 사실 endpoint를 읽으므로 shell이 아니라 상위 layout이 넣는다. 있으면 메뉴와 계정 사이
   * 가운데에 서고, 좁은 폭에서는 계정 바로 앞의 돋보기가 된다.
   */
  readonly search?: React.ReactNode;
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
export function TopBar({ account, search, operatorGate }: TopBarProps) {
  return (
    <header
      data-slot='workspace-header'
      className='sticky top-0 z-30 border-b border-line bg-panel'
    >
      {/* 로고 글자는 토큰 제목 크기(24px)라 시안(22px)보다 6px 넓다. 로고와 메뉴 사이를 40이 아니라 34로 두어 메뉴가 시안과
          같은 자리에 서게 한다(#305 인수 기준). 1024보다 좁은데 돋보기까지 서면 그 간격으로는 683 사이트 창에서 메뉴 끝이
          잘려(2026-12-11 실측 21px) 간격을 16으로 줄인다(시안 1e). */}
      <div
        data-slot='workspace-header-inner'
        className={cn(
          'flex h-full items-center gap-8.5 px-4 sm:px-8',
          search === undefined ? null : 'max-lg:gap-4'
        )}
      >
        <BrandLink />
        <div className='flex min-w-0 items-center overflow-x-auto'>
          <LinkNav label='주 메뉴' items={mainMenu} variant='menu' />
          {operatorGate?.(
            <span data-slot='workspace-operator-menu' className='contents'>
              <span aria-hidden className='mx-2 h-6 w-px shrink-0 bg-line' />
              <LinkNav label='운영 메뉴' items={operatorMenu} variant='menu' />
            </span>
          )}
        </div>
        {/*
          검색이 있으면 좁은 폭에서는 돋보기와 계정이 한 덩이로 붙는다. 머리 간격(34)을 둘 사이에도 두면 그만큼 메뉴가 잘린다.
          1024부터는 덩이를 풀어(contents) 검색 칸이 메뉴와 계정 사이 가운데에 선다.
        */}
        <div
          data-slot='workspace-account'
          className={cn(
            'ms-auto flex shrink-0 items-center',
            search === undefined ? null : 'gap-2 lg:contents'
          )}
        >
          {search}
          {account}
        </div>
      </div>
    </header>
  );
}
