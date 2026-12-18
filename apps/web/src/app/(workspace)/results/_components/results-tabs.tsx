/**
 * @module 책임: 결과의 보기 탭(`내 공고`·`내 지역 다른 공고`)을 머리 판 안 2px 밑줄 링크로 그린다. 탭은 다른 자료를 읽는 주소 조각이라
 * 패널 전환 탭이 아니라 링크이고, 고른 탭은 `aria-current`가 말한다(04-results §4.1, 시안 R3 `.vtabs`).
 */
import Link from 'next/link';

import { resultsTabs } from '@/shell/layout/nav-config';

/** 탭 이름·주소는 메뉴 묶음 정의(`resultsTabs`) 하나에서 읽는다 — 머리 찾기 판의 `결과` 묶음과 어긋나지 않게 한다(#1019). */
export function ResultsTabs({ current }: { readonly current: 'mine' | 'others' }) {
  return (
    <nav
      aria-label='결과 보기'
      className='mt-4 flex gap-6 overflow-x-auto border-b border-press [scrollbar-width:none] max-sm:mt-3 max-sm:gap-4'
    >
      {resultsTabs.map((tab, index) => {
        const here = (index === 0 ? 'mine' : 'others') === current;
        return (
          <Link
            key={tab.url}
            href={tab.url}
            aria-current={here ? 'page' : undefined}
            className='-mb-px shrink-0 border-b-2 border-transparent pt-2 pb-2.5 text-body font-medium whitespace-nowrap text-ink-2 outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-[current=page]:border-ink-1 aria-[current=page]:text-ink-1'
          >
            {tab.title}
          </Link>
        );
      })}
    </nav>
  );
}
