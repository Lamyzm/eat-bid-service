/**
 * @module 책임: 위 머리 한 줄(로고·메뉴 넷·찾기 자리·계정 자리)의 배치와 높이를 소유한다. 본문과 같은 좌우 여백 안에 서서 로고의
 * 왼쪽 끝과 화면 제목의 왼쪽 끝이 같은 세로줄에 선다.
 */
import { BrandLink } from './brand-link';
import { LinkNav } from './main-menu';
import {
  accountOnlyMenu,
  mainMenu,
  menuGroups,
  operatorMenu,
  operatorMenuGroup,
  type NavGroup
} from './nav-config';

interface TopBarProps {
  /** 세션을 읽는 계정 자리다. shell은 endpoint를 읽지 않으므로 상위 layout이 넣는다. */
  readonly account?: React.ReactNode;
  /**
   * 운영자 메뉴를 감싸는 문이다. 메뉴의 모양과 자리는 머리가 소유하고, 운영자인지는 세션을 읽는 쪽이 답한다 — 머리는 세션을 모른다.
   * 문이 없으면 운영자 메뉴를 그리지 않는다.
   */
  readonly operatorGate?: (menu: React.ReactNode) => React.ReactNode;
  /**
   * 메뉴 넷과 `내 계정` 하나 가운데 무엇을 그릴지 고르는 문이다. 이용권이 없는 계정은 사이트에서 `내 계정`만 열린다(ADR 0089 사용자 결정 F).
   * 두 메뉴의 모양은 머리가 소유하고, 어느 쪽인지는 세션을 읽는 쪽이 답한다. 문이 없으면 메뉴 넷이다.
   */
  readonly menuGate?: (full: React.ReactNode, accountOnly: React.ReactNode) => React.ReactNode;
  /**
   * 머리 찾기 칸 자리다(#938). 찾기는 제품 endpoint를 읽으므로 shell이 그리지 않고 상위 layout이 넣는다. 판에 그릴 메뉴 묶음은 머리가 소유한
   * 정의(`menuGroups`)를 넘겨 메뉴·탭·판이 어긋나지 않게 한다. 운영 묶음은 운영자인지 아는 쪽(세션을 읽는 문)이 붙인다(#1019).
   */
  readonly search?: (menu: readonly NavGroup[], operator: NavGroup) => React.ReactNode;
}

/**
 * 머리는 화면을 내려도 위에 붙어 있다. 그 높이는 `--workspace-header-height`가 소유하고, 아래 sticky 자리들이 같은 값을 읽는다
 * (workspace-layout.css). 부품판 머리처럼 아래 선 없이 흰 판과 회색 바탕의 차이로만 본문과 갈린다.
 */
export function TopBar({ account, operatorGate, menuGate, search }: TopBarProps) {
  const full = <LinkNav label='주 메뉴' items={mainMenu} variant='menu' />;
  return (
    <header data-slot='workspace-header' className='sticky top-0 z-30 bg-panel'>
      {/* 로고와 메뉴 사이 16은 부품판 값(로고 오른쪽 12 + 줄 간격 4)이다. 좌우 여백은 화면 틀(PageFrame)과 같아야 로고 x와
          제목 x가 맞는다(#305). */}
      <div data-slot='workspace-header-inner' className='flex h-full items-center gap-4'>
        <BrandLink />
        <div className='flex min-w-0 items-center overflow-x-auto [scrollbar-width:none]'>
          {menuGate === undefined
            ? full
            : menuGate(full, <LinkNav label='주 메뉴' items={accountOnlyMenu} variant='menu' />)}
          {operatorGate?.(
            <span data-slot='workspace-operator-menu' className='contents'>
              <span aria-hidden className='mx-2 h-6 w-px shrink-0 bg-line' />
              <LinkNav label='운영 메뉴' items={operatorMenu} variant='menu' />
            </span>
          )}
        </div>
        <div className='ms-auto flex shrink-0 items-center gap-1'>
          {search?.(menuGroups, operatorMenuGroup)}
          <div data-slot='workspace-account' className='flex shrink-0 items-center'>
            {account}
          </div>
        </div>
      </div>
    </header>
  );
}
