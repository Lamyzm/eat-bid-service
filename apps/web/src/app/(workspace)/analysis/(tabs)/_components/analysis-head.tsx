/**
 * @module 책임: 심화 분석 탭 화면의 머리 줄(주소 탭·오른쪽 도구 자리)을 그린다. 화면·뼈대·오류가 같은 머리를 써서 불러오는
 * 동안과 다 불러온 뒤 탭이 같은 자리에 선다.
 */
import type { ReactNode } from 'react';

import { LinkTabs } from '@/shared/ui/link-tabs';
import { analysisTabs } from '@/shell/layout/nav-config';

export type AnalysisTab = 'mine' | 'national' | 'today';

// 탭 이름·주소는 메뉴 묶음 정의(`analysisTabs`) 하나에서 읽는다 — 머리 찾기 판의 `심화 분석` 묶음과 어긋나지 않게 한다(#1019). 탭은 주소가
// 있는 화면만 둔다 — 없는 주소를 미리 링크하지 않는다.
const TAB_OF_URL: Record<string, AnalysisTab> = {
  '/analysis': 'mine',
  '/analysis/national': 'national',
  '/analysis/today': 'today'
};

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
        items={analysisTabs.map((item) => ({
          href: item.url,
          label: item.title,
          current: TAB_OF_URL[item.url] === current
        }))}
      />
      {tools === undefined ? null : (
        <div className='ml-auto flex flex-wrap items-center gap-2'>{tools}</div>
      )}
    </div>
  );
}
