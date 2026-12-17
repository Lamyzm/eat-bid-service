/** @module 책임: 내 계정 사업장 화면과 같은 판 꼴 틀·머리·판 자리를 가진 최초 route loading 표시를 제공한다(#1065). */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';
import { AccountTabs } from '@/shell/layout/account-tabs';

import './setup-screen.css';

export function SetupScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='setup-title'
      slot='setup-screen'
      className='setup-frame gap-4'
    >
      <PageHeader id='setup-title' title='내 계정' />
      <AccountTabs />
      <div className='setup-board'>
        <Skeleton className='setup-ready h-72 w-full rounded-panel' />
        <Skeleton className='setup-add h-48 w-full rounded-panel' />
        <Skeleton className='setup-main h-64 w-full rounded-panel' />
      </div>
    </PageFrame>
  );
}
