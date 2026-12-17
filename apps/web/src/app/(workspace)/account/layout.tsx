/**
 * @module 책임: 내 계정 탭들(사업장 · 지난 리포트 · 연락·알림)이 함께 쓰는 틀 — 판 꼴 틀·머리(`내 계정` + 로그인 계정)·주소 탭 줄 — 을
 * 소유한다. 탭을 바꿔도 이 틀은 다시 그리지 않고 아래 탭 몸만 바뀐다(10-next-batch §10.2, #317).
 */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { AccountTabs } from '@/shell/layout/account-tabs';

import { AccountLoginLabel } from './_components/account-login-label';

import './_components/account-screen.css';

export default function AccountLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame
      width='panels'
      labelledBy='account-title'
      slot='account-screen'
      className='account-frame gap-4'
    >
      {/* 로그인 계정은 제목 바로 옆에 본문 크기로 선다(와이어 내 계정 A안). 머리 오른쪽 끝에 두면 넓은 화면에서 제목과 갈라진다. */}
      <div className='flex flex-wrap items-baseline gap-x-4 gap-y-1'>
        <PageHeader id='account-title' title='내 계정' />
        <AccountLoginLabel />
      </div>
      {/* 탭 줄은 초점 고리 자리로 바깥 여백을 4씩 당긴다. 틀의 한 줄 폭을 넘지 않게 한 겹 감싼다. */}
      <div className='min-w-0'>
        <AccountTabs />
      </div>
      {children}
    </PageFrame>
  );
}
