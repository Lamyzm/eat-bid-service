/**
 * @module 책임: 위 머리 한 줄(로고·메뉴·찾기 자리·화면이 끼우는 자리·계정 자리)의 배치와 높이를 소유한다. 모든 화면에서 한 폭으로 서서 화면을 옮겨도
 * 움직이지 않고, 좁은 창에서는 메뉴가 둘째 줄로 내려가며, 스크롤하면 유리로 붙는다(유리와 폭의 값은 workspace-layout.css).
 */
import { DockSlotHost } from '@/shared/ui/workspace-dock-slots';

import { BrandLink } from './brand-link';
import { GlassHeader } from './glass-header';
import { LinkNav } from './main-menu';
import { mainMenu, menuGroups, operatorMenu, operatorMenuGroup, type NavGroup } from './nav-config';

interface TopBarProps {
  /** 세션을 읽는 계정 자리다. shell은 endpoint를 읽지 않으므로 상위 layout이 넣는다. */
  readonly account?: React.ReactNode;
  /** 확장을 연결하기 전에만 서는 `확장 설치` 자리다. 연결 여부는 세션을 읽는 쪽이 답한다. */
  readonly extensionEntry?: React.ReactNode;
  /**
   * 운영자 메뉴를 감싸는 문이다. 메뉴의 모양과 자리는 머리가 소유하고, 운영자인지는 세션을 읽는 쪽이 답한다 — 머리는 세션을 모른다.
   * 문이 없으면 운영자 메뉴를 그리지 않는다.
   */
  readonly operatorGate?: (menu: React.ReactNode) => React.ReactNode;
  /**
   * 머리 찾기 칸 자리다(#938). 찾기는 제품 endpoint를 읽으므로 shell이 그리지 않고 상위 layout이 넣는다. 판에 그릴 메뉴 묶음은 머리가 소유한
   * 정의(`menuGroups`)를 넘겨 메뉴·탭·판이 어긋나지 않게 한다. 운영 묶음은 운영자인지 아는 쪽(세션을 읽는 문)이 붙인다(#1019).
   */
  readonly search?: (menu: readonly NavGroup[], operator: NavGroup) => React.ReactNode;
}

/**
 * 머리는 화면을 내려도 위에 붙어 있다. 그 높이는 `--workspace-header-height`가 소유하고, 아래 sticky 자리들이 같은 값을 읽는다
 * (workspace-layout.css). 맨 위에서는 투명해 바탕 위에 서고, 화면을 내리면 유리로 붙는다(`GlassHeader`, PDR-0035). 안쪽 폭은
 * 모든 화면에서 한 폭이라 메뉴를 눌러 옮기는 동안 로고·메뉴·계정 자리가 움직이지 않는다(#1171).
 */
export function TopBar({ account, extensionEntry, operatorGate, search }: TopBarProps) {
  return (
    <GlassHeader>
      {/* 로고와 메뉴 사이 16은 부품판 값(로고 오른쪽 12 + 줄 간격 4)이다. 좌우 여백은 화면 틀(PageFrame)과 같은 셸 여백이라 판 꼴
          화면에서 로고 x와 제목 x가 맞는다(#305). */}
      <div data-slot='workspace-header-inner' className='flex h-full items-center gap-4'>
        <BrandLink to='dashboard' />
        <div
          data-slot='workspace-menu-row'
          className='flex min-w-0 items-center overflow-x-auto [scrollbar-width:none]'
        >
          {/* 이용권과 상관없이 메뉴가 모두 열린다(2026-12-19 사장님 결정, #1157). 앞으로 넣을 값만 화면 안에서 가려진다. */}
          <LinkNav label='주 메뉴' items={mainMenu} variant='menu' />
          {operatorGate?.(
            <span data-slot='workspace-operator-menu' className='contents'>
              <span aria-hidden className='mx-0.5 h-6 w-px shrink-0 bg-line xl:mx-2' />
              <LinkNav label='운영 메뉴' items={operatorMenu} variant='menu' />
            </span>
          )}
        </div>
        <div className='ms-auto flex shrink-0 items-center gap-1'>
          {/* 오른쪽 묶음의 맨 앞이라 서버의 답이 늦게 와도 찾기와 계정 자리가 밀리지 않는다. */}
          {extensionEntry}
          {/* 늘 있지 않은 표지(수집 늦음)의 자리다. 메뉴와 찾기 사이의 빈 곳으로 자라 찾기를 밀지 않는다. */}
          <DockSlotHost slot='header-notice' className='hidden empty:hidden lg:block' />
          {search?.(menuGroups, operatorMenuGroup)}
          <DockSlotHost slot='header' />
          <div data-slot='workspace-account' className='flex shrink-0 items-center'>
            {account}
          </div>
        </div>
      </div>
    </GlassHeader>
  );
}
