/** @module 책임: 위 머리·화면이 주입하는 보조 패널 자리·바닥글을 단일 main landmark의 공통 workspace shell로 조립한다. */
import type { BrandDestination } from './brand-link';
import { HydrateTogether } from './hydrate-together';
import type { NavGroup } from './nav-config';
import { SiteFooter } from './site-footer';
import { TopBar } from './top-bar';
import { WorkspacePage } from './workspace-page';
import { DockSlotHost, DockSlotsProvider } from '@/shared/ui/workspace-dock-slots';
import './workspace-layout.css';

interface ApplicationShellProps {
  readonly children: React.ReactNode;
  /** 로고가 여는 곳이다. 넘기지 않으면 대시보드다. */
  readonly brandTo?: BrandDestination;
  /** session store를 읽는 계정 자리는 shell이 아니라 상위 layout이 위 머리 오른쪽에 주입한다(ADR 0023, ADR 0032 §1). */
  readonly account?: React.ReactNode;
  /** 운영자 메뉴를 그릴지는 세션이 답하므로, 그 판정을 하는 문을 같은 방식으로 주입받는다. */
  readonly operatorGate?: (menu: React.ReactNode) => React.ReactNode;
  /** 머리 찾기 칸도 endpoint를 읽으므로 같은 방식으로 주입받는다(#938). Ctrl K는 이 칸이 받는다 — 가운데 명령 창은 걷었다. */
  readonly search?: (menu: readonly NavGroup[], operator: NavGroup) => React.ReactNode;
}

/**
 * 업무 route들이 같은 위 머리와 본문 틀을 공유하도록 소유하는 서버 셸이다. cookies()를 읽지 않아 static shell로
 * prerender되고(ADR 0028), 지금 화면 표시와 계정만 각자의 Suspense leaf가 request 시점에 채운다.
 */
export function ApplicationShell({
  children,
  brandTo,
  account,
  operatorGate,
  search
}: ApplicationShellProps) {
  return (
    <DockSlotsProvider>
      <HydrateTogether>
        <a
          href='#main-content'
          className='sr-only rounded-control bg-panel px-3 py-2 text-label font-semibold focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:ring-2 focus:ring-ring'
        >
          본문으로 건너뛰기
        </a>
        <div data-workspace-shell className='flex min-h-dvh flex-col bg-background'>
          <TopBar brandTo={brandTo} account={account} operatorGate={operatorGate} search={search} />
          <main
            id='main-content'
            tabIndex={-1}
            className='flex-1 scroll-mt-(--workspace-header-height) outline-none'
          >
            <div data-slot='workspace-columns'>
              <WorkspacePage>{children}</WorkspacePage>
              <DockSlotHost slot='panel' />
            </div>
          </main>
          <SiteFooter />
        </div>
      </HydrateTogether>
    </DockSlotsProvider>
  );
}
