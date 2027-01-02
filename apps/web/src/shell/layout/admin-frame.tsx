/**
 * @module 책임: 운영 틀의 왼쪽 메뉴 여닫기 상태를 쥐고, 넓은 화면에서는 펼침·아이콘만 접힘으로, 휴대폰에서는 왼쪽 시트로 같은 메뉴를
 * 그리며 위 머리(메뉴 단추·명령 검색·계정)와 본문을 한 자리에 놓는다. 통화 화면에서는 메뉴와 위 머리를 걷고 본문만 둔다.
 */
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { isFirmCallPath } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Separator } from '@/shared/ui/separator';
import { Sheet, SheetContent, SheetTitle } from '@/shared/ui/sheet';

import { AdminNav, AdminNavLink } from './admin-nav';
import SearchInput from './command-palette/search-input';
import { useGuardedLink } from './leave-guard';
import { adminMenu, ownerHome } from './nav-config';
import { SkipLink } from './skip-link';

function SidebarBody({
  collapsed,
  onNavigate
}: {
  readonly collapsed: boolean;
  readonly onNavigate?: () => void;
}) {
  const holdHome = useGuardedLink('/admin');
  return (
    <nav aria-label='운영 메뉴' className='flex h-full flex-col gap-4 px-2 pb-3'>
      <Link
        href='/admin'
        onClick={onNavigate}
        onNavigate={holdHome}
        className={cn(
          'pressable flex h-16 shrink-0 items-center gap-2 px-2.5 text-body font-extrabold tracking-tight text-ink-1',
          collapsed && 'justify-center px-0'
        )}
      >
        <span aria-hidden className='size-6 shrink-0 rounded-chip bg-brand' />
        <span className={cn(collapsed && 'sr-only')}>eatbid 운영</span>
      </Link>
      <div className='min-h-0 flex-1 overflow-y-auto'>
        <AdminNav groups={adminMenu} collapsed={collapsed} onNavigate={onNavigate} />
      </div>
      <Separator />
      <AdminNavLink
        item={ownerHome}
        collapsed={collapsed}
        current={false}
        onNavigate={onNavigate}
      />
    </nav>
  );
}

interface AdminFrameProps {
  readonly children: React.ReactNode;
  readonly account?: React.ReactNode;
}

/**
 * 여닫기 상태는 이 틀 안에만 둔다. 다시 열면 펼친 메뉴로 시작한다 — 쿠키로 기억하면 틀이 요청마다 쿠키를 읽어 static shell을
 * 잃는다(ADR 0028). 넓은 화면 단추와 휴대폰 단추는 CSS 폭 경계(md)로 하나만 보인다. JS로 폭을 물으면 서버 그림과 첫 그림이 어긋난다.
 */
export function AdminFrame({ children, account }: AdminFrameProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // 통화하는 동안에는 대본과 번호에 화면을 다 쓴다. 메뉴 자리는 비워 두되 본문의 자리는 그대로라, 숨겨 둔 앞 화면이 다시 마운트되지 않는다.
  const calling = isFirmCallPath(usePathname());
  return (
    <div data-admin-shell className='flex min-h-dvh bg-background'>
      <SkipLink />
      {calling ? null : (
        <div
          id='admin-sidebar'
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-panel transition-[width] duration-[var(--motion-duration-panel)] md:block print:hidden',
            collapsed ? 'w-16' : 'w-64'
          )}
        >
          <SidebarBody collapsed={collapsed} />
        </div>
      )}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side='left' className='w-64 gap-0 bg-panel p-0'>
          <SheetTitle className='sr-only'>운영 메뉴</SheetTitle>
          <SidebarBody collapsed={false} onNavigate={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className='flex min-w-0 flex-1 flex-col'>
        {calling ? null : (
          <header className='sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-panel px-4 print:hidden'>
            <Button
              variant='ghost'
              size='icon'
              aria-label={collapsed ? '메뉴 펼치기' : '메뉴 접기'}
              aria-controls='admin-sidebar'
              className='hidden md:inline-flex'
              onClick={() => setCollapsed((previous) => !previous)}
            >
              <Icons.panelLeft aria-hidden />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              aria-label='메뉴'
              aria-haspopup='dialog'
              aria-expanded={sheetOpen}
              className='md:hidden'
              onClick={() => setSheetOpen(true)}
            >
              <Icons.panelLeft aria-hidden />
            </Button>
            <span aria-hidden className='h-6 w-px shrink-0 bg-line' />
            <div className='min-w-0 flex-1 md:flex-none'>
              <SearchInput />
            </div>
            <div className='ms-auto flex shrink-0 items-center'>{account}</div>
          </header>
        )}
        {/* 운영 바탕과 판 위에서 뼈대의 기본색은 바탕과 거의 같아 빈 화면으로 보인다(#1735). */}
        <main
          id='main-content'
          tabIndex={-1}
          className='min-w-0 flex-1 scroll-mt-16 outline-none **:data-[slot=skeleton]:bg-line-2'
        >
          {children}
        </main>
      </div>
    </div>
  );
}
