/**
 * @module 책임: 심화 분석 탭 화면의 머리 줄(주소 탭·오른쪽 도구 자리)을 그린다. 화면·뼈대·오류가 같은 머리를 써서 불러오는
 * 동안과 다 불러온 뒤 탭이 같은 자리에 선다.
 */
import type { ReactNode } from 'react';

import { LinkTabs } from '@/shared/ui/link-tabs';

export type AnalysisTab = 'mine' | 'national' | 'today';

// 메뉴와 머리 찾기에서 이 화면이 빠져(#1403) 탭 이름·주소는 이 화면만 쓴다. 탭은 주소가 있는 화면만 둔다 — 없는 주소를 미리 링크하지 않는다.
const TABS = [
  { tab: 'today', label: '오늘 수집', href: '/analysis/today' },
  { tab: 'mine', label: '내 지역', href: '/analysis' },
  { tab: 'national', label: '전국', href: '/analysis/national' }
] as const satisfies readonly { tab: AnalysisTab; label: string; href: string }[];

export function AnalysisHead({
  current,
  tools
}: {
  readonly current: AnalysisTab;
  /** 오른쪽 도구 줄(사업장·기간)이다. 탭마다 다르고 불러오는 동안에는 비운다. */
  readonly tools?: ReactNode;
}) {
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
      <LinkTabs
        label='심화 분석 보기'
        items={TABS.map(({ tab, label, href }) => ({ href, label, current: tab === current }))}
      />
      {tools === undefined ? null : (
        <div className='ml-auto flex flex-wrap items-center gap-2'>{tools}</div>
      )}
    </div>
  );
}
